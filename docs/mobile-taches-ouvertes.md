# VisioDoc mobile : les 29 tâches ouvertes de Berton

État au 5 décembre 2026. Sources : Planii (projet VisioDoc, filtre « Berton » : 21 « À faire », 8 « En cours »),
le [guide d'intégration mobile (Notion)](https://app.notion.com/p/Guide-d-int-gration-mobile-UAT-40e758ac117381dd892afbc1307da354),
le code (branche `dev`) et le dépôt backend `mackrizo/visiodoc243`, branche `backend-sync`.

« Présent dans le code » veut dire que l'écran ou le service existe. **Rien n'a été testé sur appareil ni contre le serveur.**

## À régler avant tout test

- **`.env` pointe sur la Production** (`cftqxuxhsellvquidpxr`). Le guide interdit tout test sur Pro. Il faut y mettre
  l'URL UAT (`https://pslypdfjmjetjhtpzwip.supabase.co`) et la clé anonyme UAT.
- **Connexion WhatsApp : codée, pas prouvée.** L'app appelle `signInWithOtp` ; le serveur (`auth-send-sms-hook`)
  envoie le code par WhatsApp (Labelflow). La PR #18 indique qu'aucun envoi réel n'a été testé, et qu'un numéro hors
  +243 peut encore recevoir un SMS. Test à faire sur UAT avec un vrai numéro.

## Résumé

| État | Nombre | Numéros |
|---|---|---|
| Présent dans le code, à tester puis clôturer | 17 | 3, 7, 11 à 17, 19, 22, 23, 25 à 29 |
| Codé le 5 déc., fusionné dans `main` (PR #30) | 3 | 4, 6, 24 |
| Codé le 5 déc., fusionné dans `main` (PR #31) | 1 | 8 |
| Codé le 5 déc. (branche `chore/expo-sdk-58`) | 1 | 2 |
| Bloqué par une décision ou un contrat serveur | 3 | 1, 18, 20 |
| Hors code mobile, ou à faire en dernier | 4 | 5, 9, 10, 21 |

## B. Codé le 5 décembre

### 2. Migration Expo SDK 57 → 58 (P2, cible 15 déc.)
Expo `58.1.1` (version recommandée par Expo, plus récente que le 58.0.25 du ticket), React Native `0.88.1`, React `19.3.0`.
Adaptations : barre d'onglets (`emitter` / `navigateToTab`), écran de paiement (événement `beforeRemove` supprimé),
routes web asynchrones désactivées (erreur « Requiring unknown module » à l'export), `react-test-renderer` ajouté.
Vérifié : tests, types (2 erreurs préexistantes), bundles iOS, Android et web, `expo-doctor` 19/20 (reste : `eas-cli`
en dépendance, déjà là avant), connexion et onglets praticien sur le web en démonstration.
**Reste** : nouveau build EAS et parcours complet sur appareil, UAT : onglets natifs iOS, paiement, appel vidéo
(`react-native-webview` passe en 14), notifications, build Android de production (R8 activé par défaut). La PR
Dependabot #28 et une partie de #24 et #25 deviennent sans objet.
**Attention** : en SDK 58, le `.env` local entre dans un export même avec une variable vide ou `EXPO_NO_DOTENV=1`.

### 8. Ordonnance structurée par le praticien, adulte et enfant (P4)
Écran « Ordonnance numérique », ouvert depuis le rapport de consultation : patient ou enfant (âge, poids, allergies),
recherche au catalogue ou saisie libre, brouillon, signature définitive avec confirmation, puis
`notify-prescription-issued`. Même contrat que le web UAT (numéro `RX-AAAAMMJJ-NNNN`, hash SHA-256 d'un jeton aléatoire).
Différences voulues : aucune posologie préremplie ; le champ texte libre « prescription » du rapport n'est pas réécrit.
Bibliothèque ajoutée : `expo-crypto` (module natif : **nouveau build de développement nécessaire**).
Vérifié : tests unitaires et affichage web en mode démonstration.
**Reste** : sur UAT, créer et signer avec un praticien validé, vérifier la règle « patient déjà consulté »
(migration `20261119300000`), la notification et le QR ; test sur appareil. Le web ne fixe pas de date d'expiration.

### 4. Ordonnances et QR code (P3)
Liste « Mes ordonnances » (bouton dans le dossier médical, et notification « ordonnance émise ») et détail avec
médicaments et QR vers `https://visiodoc.cd/?verify_rx=<qr_token_hash>`. QR seulement si l'ordonnance est signée, émise
ou partiellement délivrée, et non échue. Bibliothèque ajoutée : `react-native-qrcode-svg`.
Vérifié : tests unitaires et affichage web en mode démonstration.
**Reste** : sur UAT, une vraie ordonnance, puis le scan du QR vers la page de vérification ; test sur appareil.

### 6. Pièces jointes : 6 formats, 10 Mo (P4)
Sélecteur limité à PDF, JPEG, PNG, WebP, HEIC, HEIF ; refus avant envoi au-delà de 10 Mo ; refus du serveur traduit.
Le ticket disait qu'aucun écran n'envoyait de fichier : le formulaire praticien (`record-form.tsx`) le fait.
**Reste** : test sur appareil.

### 24. Tarif et montant net du praticien (P6)
Écran « Tarif consultation » (lecture seule), accessible depuis l'accueil praticien : tarif (`public_provider_listing`),
frais du pays (`payment_fee_config`), net = tarif × (1 − frais), comme le calcul serveur d'absence.
**À confirmer avec Chris** : l'exemple de l'admin web dit que le patient paie tarif × (1 + frais), ce qui contredit la déduction.
**Reste** : vérifier sur UAT qu'un praticien peut lire sa ligne de frais.

## C. Présent dans le code : à tester sur UAT puis clôturer

| N° | Tâche | Où | Scénario de test |
|---|---|---|---|
| 3 | Revue et fusion des PR | PR #1 à #13 toutes fusionnées | Rien à tester ; clôturer |
| 7 | Griser l'analyse IA (MOB-1011-1) | `(provider)/profile` : « Analyse IA, bientôt disponible », désactivée | Vérifier qu'elle est grisée et sans action |
| 11 | Médecin : connexion par téléphone | `(auth)/phone-login` (rôle praticien) | Code reçu, accès à l'espace praticien |
| 12 | Médecin : démarrer et noter | `call/[room]`, `provider/consultation-report/[id]` | Rejoindre, rédiger, terminer |
| 13 | Médecin : dossiers médicaux | `patient/[id]`, `patient/record-form` | Créer, modifier, archiver |
| 14 | Médecin : profil | `profile-edit`, `provider/specializations`, `specialty-change` | Modifier et relire |
| 15 | Médecin : liste des patients | `(provider)/patients` | Liste et fiche, adulte et enfant |
| 16 | Médecin : abonnement | `provider/subscription` | Paiement ; vérifier quand « bientôt disponible » s'affiche. Mobile Money = débit réel, même sur UAT |
| 17 | Médecin : statut de validation | `accessPolicy.ts`, accueil praticien | Les 7 valeurs de `doctor_status` |
| 19 | Patient : portefeuille | `(patient)/wallet` | Solde et historique après un crédit |
| 22 | Médecin : agenda | `(provider)/consultations` | Aujourd'hui et à venir |
| 23 | Médecin : connexion | `(auth)/login-provider` | E-mail, téléphone, WhatsApp |
| 25 | Médecin : disponibilités et congés | `provider/availability`, `availability-overrides` | Créneau visible côté patient |
| 26 | Médecin : inscription | `(auth)/register-provider` | Genre, licence, documents |
| 27 | Médecin : tableau de bord | `(provider)/index` | Chiffres cohérents avec le web |
| 28 | Patient : connexion par téléphone | `(auth)/phone-login` | Code, délai de 60 s, e-mail et mot de passe |
| 29 | Patient : tableau de bord | `(patient)/index` | Prochaine consultation et statistiques |

## D. Bloqué : une réponse de Chris est nécessaire

| N° | Tâche | Question |
|---|---|---|
| 1 | Discussion pièces jointes | Les 7 points du ticket (qui envoie, quoi, quand, qui voit, qui supprime, formats, maintenant ou plus tard) |
| 18 | Patient : analyse IA des symptômes | Quel service serveur appeler ? Le guide n'en décrit aucun |
| 20 | Patient : recharge du portefeuille | Le portefeuille patient est un avoir ; aucun contrat de recharge patient. Les boutons « Recharger » et « Envoyer » ne font rien : les construire ou les retirer ? |

## E. Hors code mobile ou en dernier

| N° | Tâche | Condition |
|---|---|---|
| 5 | POC agent WhatsApp (n8n + Meta) | Accès au n8n de Chris et au numéro de test Meta ; UAT uniquement |
| 9 | Liens App Store et Google Play | Attend la publication (Chris) |
| 10 | Essai SDK natif Jitsi (2 à 3 jours) | Build de développement, appareils réels, consultation de test positionnée sur UAT |
| 21 | Transcription d'appel | Étude chiffrée seulement, hors MVP |

## Plan

1. Passer l'environnement local sur UAT et obtenir les comptes de test.
2. Relire la branche `feat/ordonnance-praticien` (tâche 8).
3. Tâches 8 et 4 : tester sur UAT une vraie ordonnance, de la signature au scan du QR.
4. Passe de test sur appareil de la section C ; clôturer dans Planii ce qui passe, ouvrir un bug sinon (WhatsApp en premier).
5. Tâche 2 (Expo 58) : build EAS et test sur appareil avant le 15 décembre.
6. Tâche 10 (Jitsi), en dernier.
