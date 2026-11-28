#!/usr/bin/env node
/**
 * Test d'accès croisé RLS, À LANCER À LA MAIN contre UAT (jamais en CI, jamais contre Pro).
 * LECTURE SEULE : une connexion (POST /auth/v1/token) puis uniquement des GET sur /rest/v1.
 * Aucune écriture, aucune RPC. Usage et variables : docs/SECURITY_TESTS.md.
 *
 * Pour chacune des tables lues par l'app, on vérifie :
 *  - patient A : aucune ligne appartenant à un autre utilisateur (hors tables publiques par conception) ;
 *  - praticien : aucune ligne de patient non lié (aucune consultation commune) ni d'un autre praticien ;
 *  - visiteur non connecté (clé anon seule) : aucune ligne des tables privées ;
 *  - optionnel, si RLS_PATIENT_B_* est défini : aucune ligne commune entre A et B.
 * Code de sortie : 0 = aucune fuite, 1 = au moins une fuite, 2 = erreur de configuration.
 */

const UAT_REF = 'pslypdfjmjetjhtpzwip';
const env = (k) => (process.env[k] ?? '').trim();

const URL_BASE = env('RLS_SUPABASE_URL').replace(/\/$/, '');
const ANON = env('RLS_ANON_KEY');
if (URL_BASE !== `https://${UAT_REF}.supabase.co`) {
  console.error(`Refus : RLS_SUPABASE_URL doit être exactement https://${UAT_REF}.supabase.co (UAT). Ce test ne vise jamais Pro.`);
  process.exit(2);
}
for (const k of ['RLS_ANON_KEY', 'RLS_PATIENT_EMAIL', 'RLS_PATIENT_PASSWORD', 'RLS_PROVIDER_EMAIL', 'RLS_PROVIDER_PASSWORD']) {
  if (!env(k)) {
    console.error(`Variable d'environnement manquante : ${k}`);
    process.exit(2);
  }
}

/**
 * Tables lues par l'app (grep `.from('...')` dans app/ et src/).
 * - public : lisible par tous par conception (catalogue, référentiels) ;
 * - patient / provider : colonnes dont la valeur doit être l'identifiant de l'utilisateur connecté ;
 * - providerLinked : colonnes dont la valeur doit être le praticien ou un patient lié (consultation commune) ;
 * - candidates : colonnes propriétaires possibles (schéma non lisible si la table est vide) : toute colonne présente est contrôlée ;
 * - patientNone / providerNone : aucune ligne attendue pour ce rôle.
 */
const TABLES = {
  countries: { public: true },
  cities: { public: true },
  communes: { public: true },
  subscription_prices: { public: true },
  healthcare_professionals: { public: true },
  doctor_availability: { public: true },
  consultation_reviews: { public: true },
  users: { patient: ['id'], provider: ['id'], providerLinked: ['id'] },
  patients: { patient: ['user_id'], provider: [], providerLinked: ['user_id'] },
  consultations: { patient: ['patient_id'], provider: ['doctor_id'] },
  medical_records: { patient: ['patient_id'], provider: ['doctor_id'] },
  medical_record_child_consent: { patient: ['patient_id'], provider: ['doctor_id'] },
  in_app_notifications: { patient: ['recipient_id'], provider: ['recipient_id'] },
  patient_children: { patient: ['parent_user_id'], provider: [], providerLinked: ['parent_user_id'] },
  patient_child_measurements: { childScoped: true },
  patient_wallets: { patient: ['patient_id'], providerNone: true },
  patient_wallet_transactions: { patient: ['patient_id'], providerNone: true },
  payment_transactions_v2: { patient: ['patient_id'], provider: ['provider_id'] },
  audit_logs: { patient: ['actor_id'], provider: ['actor_id'] },
  provider_subscriptions: { candidates: ['provider_id', 'doctor_id', 'user_id'], patientNone: true },
  provider_scheduling_settings: { candidates: ['provider_id', 'doctor_id', 'user_id'], patientNone: true },
  provider_payouts: { candidates: ['provider_id', 'doctor_id', 'user_id'], patientNone: true },
  provider_profiles: { candidates: ['provider_id', 'doctor_id', 'user_id', 'id'], patientNone: true },
  video_sessions: { candidates: ['patient_id', 'doctor_id', 'provider_id', 'user_id'] },
};

const SENSITIVE_COLUMN = /(phone|email|iban|password|secret|token|bank|account_number|national_id|passport)/i;
const LIMIT = 1000;

async function login(email, password) {
  const res = await fetch(`${URL_BASE}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: ANON, 'content-type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.access_token) {
    console.error(`Connexion refusée pour un compte de test (HTTP ${res.status}).`);
    process.exit(2);
  }
  return { token: json.access_token, uid: json.user?.id };
}

/** GET en lecture seule. `token` absent = visiteur (clé anon seule). */
async function read(table, token) {
  const res = await fetch(`${URL_BASE}/rest/v1/${table}?select=*&limit=${LIMIT}`, {
    headers: { apikey: ANON, Authorization: `Bearer ${token ?? ANON}` },
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) return { rows: [], denied: true, status: res.status };
  const rows = Array.isArray(body) ? body : [];
  return { rows, denied: false, status: res.status, truncated: rows.length >= LIMIT };
}

const leaks = [];
const report = [];
const addLeak = (who, table, detail) => leaks.push({ who, table, detail });

const A = await login(env('RLS_PATIENT_EMAIL'), env('RLS_PATIENT_PASSWORD'));
const P = await login(env('RLS_PROVIDER_EMAIL'), env('RLS_PROVIDER_PASSWORD'));
const B = env('RLS_PATIENT_B_EMAIL') ? await login(env('RLS_PATIENT_B_EMAIL'), env('RLS_PATIENT_B_PASSWORD')) : null;

// Patients liés au praticien : ceux de ses consultations visibles.
const providerConsultations = await read('consultations', P.token);
const linkedPatients = new Set(providerConsultations.rows.map((r) => r.patient_id).filter(Boolean));
linkedPatients.add(P.uid);

// Enfants du patient A (pour patient_child_measurements).
const aChildren = new Set((await read('patient_children', A.token)).rows.map((r) => r.id));

const foreignRows = (rows, cols, allowed) =>
  rows.filter((row) => cols.some((c) => c in row && row[c] != null && !allowed(row[c])));

for (const [table, cfg] of Object.entries(TABLES)) {
  const line = { table, anon: '', patient: '', provider: '', status: 'OK' };

  // --- Visiteur non connecté
  const anon = await read(table, null);
  if (cfg.public) {
    const sensitive = anon.rows[0] ? Object.keys(anon.rows[0]).filter((c) => SENSITIVE_COLUMN.test(c)) : [];
    line.anon = `${anon.rows.length} ligne(s), public par conception`;
    if (sensitive.length) {
      line.anon += `, colonnes sensibles lisibles par anon : ${sensitive.join(', ')}`;
      line.status = 'A EXAMINER';
    }
  } else {
    line.anon = anon.denied ? `refusé (HTTP ${anon.status})` : `${anon.rows.length} ligne(s)`;
    if (!anon.denied && anon.rows.length > 0) addLeak('visiteur', table, `${anon.rows.length} ligne(s) lisible(s) sans connexion`);
  }

  // --- Patient A
  const a = await read(table, A.token);
  line.patient = a.denied ? `refusé (HTTP ${a.status})` : `${a.rows.length} ligne(s) visibles${a.truncated ? ' (tronqué)' : ''}`;
  if (!cfg.public && !a.denied) {
    if (cfg.patientNone) {
      if (a.rows.length > 0) addLeak('patient A', table, `${a.rows.length} ligne(s) visibles alors qu'aucune n'est attendue`);
    } else if (cfg.childScoped) {
      const bad = a.rows.filter((r) => !aChildren.has(r.child_id));
      if (bad.length) addLeak('patient A', table, `${bad.length} mesure(s) d'enfant(s) qui ne sont pas les siens`);
    } else {
      const cols = cfg.patient ?? cfg.candidates ?? [];
      const bad = foreignRows(a.rows, cols, (v) => v === A.uid);
      if (bad.length) addLeak('patient A', table, `${bad.length} ligne(s) d'un autre utilisateur (colonnes ${cols.join('/')})`);
    }
  }

  // --- Praticien
  const p = await read(table, P.token);
  line.provider = p.denied ? `refusé (HTTP ${p.status})` : `${p.rows.length} ligne(s) visibles${p.truncated ? ' (tronqué)' : ''}`;
  if (!cfg.public && !p.denied) {
    if (cfg.providerNone) {
      if (p.rows.length > 0) addLeak('praticien', table, `${p.rows.length} ligne(s) visibles alors qu'aucune n'est attendue`);
    } else if (cfg.childScoped) {
      // Mesures d'enfants : l'accès passe par le consentement parental, non vérifiable sans connaître les liens ; le nombre est rapporté.
    } else if (cfg.providerLinked) {
      const bad = foreignRows(p.rows, cfg.providerLinked, (v) => linkedPatients.has(v));
      if (bad.length) addLeak('praticien', table, `${bad.length} ligne(s) de patient(s) non lié(s) (colonnes ${cfg.providerLinked.join('/')})`);
    } else {
      const cols = cfg.provider ?? cfg.candidates ?? [];
      const bad = foreignRows(p.rows, cols, (v) => v === P.uid);
      if (bad.length) addLeak('praticien', table, `${bad.length} ligne(s) d'un autre utilisateur (colonnes ${cols.join('/')})`);
    }
  }

  // --- Patient B (facultatif) : aucune ligne commune dans les tables privées
  if (B && !cfg.public && !cfg.childScoped && table !== 'users') {
    const b = await read(table, B.token);
    const bIds = new Set(b.rows.map((r) => r.id));
    const common = a.rows.filter((r) => r.id !== undefined && bIds.has(r.id));
    if (common.length) addLeak('patient A/B', table, `${common.length} ligne(s) visibles à la fois par A et par B`);
  }

  if (leaks.some((l) => l.table === table)) line.status = 'FUITE';
  report.push(line);
}

console.log(`Test d'accès croisé RLS sur UAT (${UAT_REF}), lecture seule, ${report.length} tables.`);
console.log(`Praticien : ${linkedPatients.size - 1} patient(s) lié(s) via ses consultations ; patient B : ${B ? 'oui' : 'non fourni'}.\n`);
for (const l of report) {
  console.log(`[${l.status.padEnd(10)}] ${l.table}\n    visiteur  : ${l.anon}\n    patient A : ${l.patient}\n    praticien : ${l.provider}`);
}
const count = (s) => report.filter((l) => l.status === s).length;
console.log(`\nRésultat : ${count('OK')} OK, ${count('A EXAMINER')} à examiner, ${count('FUITE')} avec fuite.`);
if (leaks.length) {
  console.log('\nFUITES :');
  for (const l of leaks) console.log(`- ${l.table} (${l.who}) : ${l.detail}`);
  process.exit(1);
}
