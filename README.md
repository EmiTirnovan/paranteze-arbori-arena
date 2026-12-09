# Paranteze & Arbori — Arena Live (Clasa a XI-a)

Aplicație web multiplayer în timp real (cu **cod QR** și **camere de clasă**) pentru lecția **Arbori binari – Reprezentarea parantezată** (convenția cu `-` pentru fiu lipsă, ex. `1(2(4,-),3(-,6))`).

Funcționează **100% static pe GitHub Pages** (fără server propriu, fără baze de date de configurat, fără chei API).

## Ce include
- **Modul Profesor (Host)** — proiectat pe tablă/proiector:
  - Generează automat un **cod de cameră** și un **cod QR** pe care elevii îl scanează cu telefonul.
  - Lobby live cu elevii conectați, setare număr runde (`8` sau `12`) și timp per întrebare (`20s / 25s / 35s`).
  - Clasament live după fiecare rundă + **Podium Top 3** la final.
- **Modul Elev (Telefon / Browser)**:
  - Scanează QR-ul → codul camerei se completează automat → alege nume & avatar → joacă live!
  - Include **5 tipuri de runde progresive**: *Desen → Text*, *Arborele crește (+1/+2 noduri)*, *Decodificare rapidă*, *Vânătoare de bug-uri* și **Runde Boss** cu tastatură rapidă pentru construit expresii parantezate.
- **Modul Antrenament Solo**:
  - Funcționează și offline/fără cameră, ideal pentru exersat acasă.

## Rulare locală
```bash
npm install
npm run dev
```

## Publicare pe GitHub Pages (2 minute)
Proiectul are deja configurat workflow-ul automat `.github/workflows/deploy.yml`:

1. Creează un repository nou (public) pe [GitHub](https://github.com/new), de exemplu `paranteze-arbori-arena`.
2. Rulează în folderul proiectului:
   ```bash
   git remote add origin https://github.com/<USERNAME>/paranteze-arbori-arena.git
   git push -u origin main
   ```
3. Pe GitHub, intră în **Settings → Pages → Build and deployment → Source** și alege **GitHub Actions**.
4. După ~60 de secunde, aplicația va fi live la:
   `https://<USERNAME>.github.io/paranteze-arbori-arena/`
