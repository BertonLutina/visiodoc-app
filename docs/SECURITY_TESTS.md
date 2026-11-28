# Tests de sécurité manuels (mobile)

Ces tests ne font pas partie de la suite Jest par défaut (`yarn test`) : ils appellent un vrai projet Supabase et se lancent à la main.

## Test d'accès croisé RLS (`scripts/security/rls-cross-access.mjs`)

Objectif : vérifier que la RLS isole bien les données, pour les 24 tables que l'app lit directement (voir `TABLES` dans le script).

- LECTURE SEULE : une connexion, puis des `GET` sur `/rest/v1`. Aucune écriture, aucune RPC.
- UAT UNIQUEMENT : le script refuse de tourner si `RLS_SUPABASE_URL` n'est pas `https://pslypdfjmjetjhtpzwip.supabase.co`. Ne jamais le pointer sur Pro.
- Hors CI : il utilise de vrais comptes de test, ne pas l'ajouter à un workflow.

Ce qui est contrôlé, table par table :

| Acteur | Attendu |
|---|---|
| Visiteur (clé anon seule) | Aucune ligne des tables privées ; pour les tables publiques par conception, alerte si une colonne sensible (téléphone, e-mail, IBAN, jeton...) est lisible |
| Patient A | Aucune ligne appartenant à un autre utilisateur (patient, enfant, dossier, portefeuille, paiement, notification) |
| Praticien | Aucune ligne d'un autre praticien, ni d'un patient sans consultation commune ; aucune ligne de portefeuille patient |
| Patient B (facultatif) | Aucune ligne commune avec A |

### Lancer le test

Variables d'environnement (jamais dans un fichier du dépôt) :

```bash
export RLS_SUPABASE_URL=https://pslypdfjmjetjhtpzwip.supabase.co
export RLS_ANON_KEY=...            # clé anon UAT (publique par conception)
export RLS_PATIENT_EMAIL=... RLS_PATIENT_PASSWORD=...
export RLS_PROVIDER_EMAIL=... RLS_PROVIDER_PASSWORD=...
# Facultatif : un second patient pour le contrôle A/B
export RLS_PATIENT_B_EMAIL=... RLS_PATIENT_B_PASSWORD=...
node scripts/security/rls-cross-access.mjs
```

Les comptes de test UAT sont dans `visiodoc-agents/uat-test-accounts.local.txt` (hors dépôt).

Code de sortie : `0` aucune fuite, `1` au moins une fuite (liste en fin de rapport), `2` erreur de configuration.

### Limites connues

- Une table vide pour un rôle ne prouve rien : elle est signalée `0 ligne(s)` mais l'isolation n'est pas exercée. Ajouter des données de test pour la couvrir.
- Les colonnes propriétaires sont déclarées dans `TABLES` ; toute nouvelle table lue par l'app doit y être ajoutée.
- `patient_child_measurements` n'est contrôlée que pour le patient (enfants du compte) ; l'accès praticien dépend du consentement parental et n'est que dénombré.
- Sans compte patient B, le contrôle repose sur le fait qu'aucune ligne visible de A n'appartient à un autre utilisateur.
- Le test ne couvre pas les écritures (UPDATE/INSERT/DELETE) ni les Edge Functions.

## Garde-fou projet Supabase au démarrage

`src/config/supabaseTarget.ts` compare, au démarrage, l'URL Supabase (et le `ref` de la clé anon quand c'est un JWT) au projet attendu pour `EXPO_PUBLIC_APP_ENV`. Il est testé par `src/config/supabaseTarget.test.ts` (suite Jest normale).

| `EXPO_PUBLIC_APP_ENV` | Projet attendu | En cas d'incohérence |
|---|---|---|
| `development` | UAT `pslypdfjmjetjhtpzwip` | Écran d'erreur bloquant + `console.error` |
| `uat` | UAT `pslypdfjmjetjhtpzwip` | Écran d'erreur bloquant + `console.error` |
| `production` (ou valeur absente) | Pro `cftqxuxhsellvquidpxr` | Écran d'erreur bloquant + `console.error` |

Les messages ne contiennent que des références de projet, jamais la clé.
