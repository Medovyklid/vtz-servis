# VTZ SERVIS — web + administrace

Statický web (HTML + lokální CSS + lokální fonty) pro odbornou správu vyhrazených
technických zařízení. Fakturační subjekt: **Medový klid holding s.r.o.**
Nic nestahuje z internetu, funguje i offline a dá se nahrát na jakýkoli hosting
včetně obyčejného FTP. Součástí je i **administrace** s evidencí klientů, zařízení,
revizí, faktur a poptávek (čistě v prohlížeči, bez serveru).

** Jak web dostat na internet (aby odkaz fungoval i s vypnutým počítačem): [JAK-NASADIT.md](JAK-NASADIT.md).**

**Live (od 20. 11. 2026):** <https://vtz-servis.netlify.app> · administrace
`<live>/admin.html` · stará adresa `vtz-audit-servis.netlify.app` převedena 301.

## Co je v této složce

| Soubor / složka | Význam |
| --- | --- |
| `index.html` | Veřejná stránka — obsah, struktura i chování (JavaScript je uvnitř). |
| `admin.html` | Administrace — přihlášení, klienti, zařízení, revize, faktury, poptávky, nastavení. |
| `checklist.html` | Tisknutelný kontrolní seznam VTZ (bez registrace). |
| `404.html` | Stránka pro neexistující adresu (ve stejném designu). |
| `robots.txt`, `sitemap.xml` | Pokyny pro vyhledávače. |
| `.htaccess`, `_headers` | Bezpečnostní hlavičky, cache a 404 pro Apache / Netlify. |
| `assets/css/site.css` | Zkompilované styly veřejného webu (Tailwind + design systém). |
| `assets/css/admin.css` | Styly administrace (nad design systémem webu). |
| `assets/js/admin*.js` | Logika administrace (jádro, formuláře, přehledy, rychlé vyhledávání). |
| `assets/js/vendor/qrcode.js` | Lokální generátor QR kódu pro QR Platbu (MIT). |
| `assets/fonts/*.woff2` | Vlastní fonty (Inter, Source Serif 4, IBM Plex Mono) — bez Google Fonts. |
| `assets/img/og-cover.png` | Náhledový obrázek pro sdílení (1200×630). |
| `assets/favicon.svg` | Ikona webu. |
| `src/fonts.css`, `src/styles.css` | Zdrojové styly (vstup pro build). |
| `tailwind.config.js`, `build.cjs`, `tools/tailwindcss.exe` | Build stylů. |
| `pack.cjs` | Sestaví nasaditelnou složku `dist/` a ZIP. |
| `set-domain.cjs` | Nastaví veřejnou adresu (canonical, og:url, sitemap, robots). |
| `serve.cjs` | Lokální náhledový server. |
| `dist/` | **To, co se nahrává na hosting.** |

## Jak web otevřít

Nejjednodušeji dvojklikem na `index.html` — vše je relativní, funguje i z disku.
Administraci otevřete jako `admin.html` (při prvním spuštění si zvolíte heslo).

Doporučený náhled (správné cache hlavičky, jako na hostingu):

```
node serve.cjs
```

a otevřít <http://127.0.0.1:8080> (resp. `/admin.html`).

## Co nahrát na hosting

Nejjednodušeji **celý obsah složky `dist/`** — vznikne příkazem:

```
node pack.cjs
```

Ručně by to byly tyto soubory:

```
index.html, admin.html, checklist.html, 404.html, robots.txt, sitemap.xml, .htaccess nebo _headers
assets/css/site.css
assets/css/admin.css
assets/js/admin*.js
assets/js/vendor/qrcode.js
assets/fonts/…            (celá složka)
assets/img/og-cover.png
assets/favicon.svg
```

## Administrace

`admin.html` je samostatná aplikace, která běží zcela v prohlížeči:

- **Přihlášení** — první spuštění vyzve k vytvoření hesla (min. 10 znaků).
  Heslo se ukládá jen jako PBKDF2 otisk (210 000 iterací, SHA-256), ne v čisté formě.
  Relace platí 20 minut nečinnosti.
- **Přehled** — dlaždice (klienti, termíny, po termínu, nezaplacené faktury),
  grafy (stav zařízení, činnost za 6 měsíců), nejbližší termíny, faktury k úhradě,
  nové poptávky, protokol aktivity a upozornění na výsledek kontroly evidence.
- **Poptávky** — evidence, filtrování, převod na klienta, hromadný přenos z CSV
  staženého z Netlify Forms, export CSV.
- **Klienti** — karta klienta s jeho zařízeními, revizemi a fakturami. Na kartě
  je tlačítko **Pasport** — tisknutelný přehled všech zařízení klienta včetně
  výrobních čísel, umístění, intervalů, příštích termínů a souhrnu stavů (tisk/PDF).
- **Zařízení** — šablony pro tlaková, plynová, elektrická a zdvihací zařízení
  (kotel, tlaková nádoba, plynovod, rozváděč, výtah, jeřáb atd.). Každá karta
  ukládá výrobce, model, výrobní číslo, umístění, datum revize, interval
  a typické parametry. Příští termín se počítá automaticky.
- **Revize** — záznamy o revizích, zkouškách, prohlídkách a školeních; uložení
  záznamu aktualizuje datum poslední a příští revize u zařízení. U každého
  záznamu jsou tlačítka **Protokol** (tisknutelný jednostránkový záznam o činnosti
  s údaji o zařízení, výsledkem, zjištěními a místy pro podpisy — tisk/PDF)
  a **Faktura** — otevře novou fakturu s předvyplněným klientem, popisem činnosti
  a poznámkou; koncept vznikne až po uložení.
- **Kalendář** — měsíční přehled termínů revizí, provedených úkonů, splatností
  faktur a otevřených úkolů. Z karty „Nejbližší termíny" na přehledu se dá přímo
  přejít na Připomenutí. Výstup **Stáhnout .ics** lze otevřít v běžném kalendáři (Outlook,
  Google Kalendář, telefon).
- **Kontrola evidence** — kontrola 10 oblastí (zařízení bez revize a po termínu,
  záznamy bez čísla zprávy, faktury a úkoly po splatnosti, klienti bez kontaktu,
  zařízení bez výrobního čísla, duplicitní čísla faktur i výrobních čísel, nastavený IBAN). Každá položka
  ukáže počet a odkazem vede do příslušné evidence; odznak počtu problémů je
  i v navigaci a zkratka na přehledu.
- **Rychlé vyhledávání** — tlačítko „Hledat“ v horní liště, klávesa `/` nebo
  `Ctrl+K`. Prohledá klienty, zařízení, revize, faktury, poptávky i úkoly a přejde
  přímo na záznam.
- **Připomenutí termínů** — souhrn zařízení, kterým se blíží nebo už uplynula
  kontrola (horizont 14/30/60/90 dnů, volitelně jen po termínu). Zařízení jsou
  seskupená podle klienta; u každého je tlačítko **Napsat e-mail**, které otevře
  připravenou zprávu v e-mailovém klientovi, a **Kopírovat text** pro SMS či jiný
  kanál. Souhrn všech klientů jde zkopírovat jedním tlačítkem. Odznak v navigaci
  ukazuje počet zařízení po termínu.
- **Karty strojů** — každé zařízení má vlastní kartu na `#/zarizeni/{id}` (tlačítko
  „Otevřít" v seznamu i ve vyhledávání). Na jedné obrazovce jsou identifikační údaje,
  všechny parametry ze šablony, stav termínu s počtem dnů, odkaz na klienta, celá
  historie revizí a rychlé akce: nová revize, faktura se předvyplněným popisem,
  tisk štítku, pasport klienta, duplikace, úprava a smazání. Duplikace připraví
  kopii včetně parametrů a označí výrobní číslo příponou `-K`.
- **Filtr termínů u zařízení** — seznam jde filtrovat na „Po termínu", „Do 30 dnů",
  „V termínu" a „Bez termínu", nově také podle druhu VTZ a klienta. Export CSV
  obsahuje 14 sloupců vč. výrobce, modelu, intervalu a poznámky.
- **Hledání v častých otázkách** — na veřejném webu v sekci Otázky lze odpovědi
  filtrovat podle slova (bez ohledu na diakritiku); nalezené položky se otevřou,
  při žádném výsledku se zobrazí odkaz na přímou poptávku. Tlačítka „Rozbalit vše"
  a „Sbalit vše" ovládají celý seznam. Bez JavaScriptu se zobrazují všechny otázky
  jako dřív.
- **Účetní export faktur** — tlačítko „Pro účetní" v přehledu faktur stáhne CSV
  se 14 sloupci (číslo, variabilní symbol, klient, IČO, DIČ, data vystavení /
  splatnosti / úhrady, stav, základ daně, DPH, celkem, měna, poznámka). Částky
  jsou jako desetinná čárka, soubor má BOM pro správné otevření v Excelu.
- **Nabídka z poptávky** — u každé poptávky tlačítko „Nabídka". Otevře editor
  s předvyplněným rozsahem z zprávy, automatickým číslem `NB-ROK-ČÍSLO`, platností,
  termínem a cenou; výsledek je tisknutelný A4 doklad s podpisovým polem. Číslo
  nabídky se uloží u poptávky, čítač lze upravit v nastavení.
- **Úkoly navázané na stroje** — úkol lze přiřadit nejen klientovi, ale i konkrétnímu
  zařízení. Na kartě stroje se pak zobrazí samostatný přehled „Otevřené úkoly" s tlačítkem
  „Nový úkol" (předvyplní zařízení, klienta i název). Výběr zařízení se automaticky omezí
  na zařízení vybraného klienta; pokud je vybráno jen zařízení, klient se doplní sám.
  Úkol navázaný na stroj vede ve vyhledávání přímo na kartu stroje, objevuje se v kalendáři
  a v exportu úkolů je pro něj samostatný sloupec „Zařízení".
- **Úkoly** — evidence práce, která čekuje na provedení. Název, termín, priorita,
  vazba na klienta a poznámka; filtr otevřené/hotové/vše, odznak počtu v navigaci.
  S termínem se úkol zobrazí v kalendáři a exportuje do `.ics`, bez termínu zůstává
  jen v seznamu. Lze ho označit jako hotový, obnovit a exportovat do CSV.
- **Pasport jednoho stroje** — z karty zařízení tlačítko „Pasport stroje“. Tisknutelný
  A4 přehled s identifikací, technickými parametry, stavem termínu a celou historií
  činností včetně čísel zpráv a techniků. Pasport celého klienta zůstává samostatně.
- **Štítek zařízení** — u každého zařízení tlačítko „Štítek“: tisknutelný štítek
  (70 × 45 mm) s názvem, klientem, výrobním číslem, umístěním, příštím termínem
  a QR kódem s identifikátorem zařízení. Vhodné nalepit přímo na zařízení.
- **Faktury** — položky s množstvím, jednotkou, cenou a sazbou DPH; výchozí stav
  „nejsme plátci DPH“. Náhled jde vytisknout nebo uložit jako PDF, obsahuje
  **QR Platbu** (podle zadaného IBANu a variabilního symbolu). Označení uhrazeno,
  duplikace do konceptu, export CSV, číslování `PŘEDPONA-ROK-ČÍSLO`.
- **Nastavení** — fakturační údaje, platební údaje pro QR Platbu, číslování
  faktur, změna hesla, export/import zálohy JSON, ukázková data, smazání všeho.

> **Důležité:** data administrace jsou uložená **jen v tomto prohlížeči**
> (localStorage). Nejsou na serveru a nesdílejí se mezi zařízeními. Pravidelně
> si stahujte zálohu (Nastavení → Stáhnout zálohu). Administrace navíc vytváří
> jednu automatickou denní kopii v prohlížeči (Nastavení → „Obnovit denní kopii“)
> a na přehledu upozorní, pokud je stažená záloha starší než týden. Ztráta dat
> prohlížeče = ztráta evidence, pokud není záloha.

## Co je potřeba doplnit

1. **Bankovní účet / IBAN** — v administraci (Nastavení → Platební údaje).
   Bez IBANu se na faktuře nevykreslí QR Platba.
2. **Veřejná adresa** — po nasazení spusťte `node set-domain.cjs https://vase-adresa.cz`
   (přepíše `canonical`, `og:url`, `og:image`, `twitter:image`, `robots.txt`, `sitemap.xml`).

Kontaktní údaje už jsou doplněné: telefon **+420 774 726 995** (Miroslav Baláž)
a e-mail **vztservis@seznam.cz**. Tlačítko „Nezávazně konzultovat situaci" v hero
sekci i všechny ostatní telefonní odkazy volají toto číslo; e-mail je použitý
v `mailto:` odkazech, poptávkovém formuláři, FAQ, patičce, 404 i JSON-LD.
V Netlify ještě nastavte Forms → `poptavka` → Form notifications na tuto adresu.

Fakturační údaje (IČO, adresa, spisová značka) jsou už doplněné dle ARES.

> Právní texty (zásady ochrany osobních údajů, disclaimer) jsou připravené jako
> obecný základ — před spuštěním je vhodné je nechat zkontrolovat.

## Napojení poptávkového formuláře

Formulář zvládá tři režimy a vybere si sám:

1. **Netlify Forms** — web běží na Netlify (`data-netlify="true"` + skryté pole
   `form-name`). Poptávky se ukládají v administraci Netlify (Forms → poptavka)
   a lze zapnout přeposílání e-mailem. Z Netlify si je pak přenesete do administrace
   přes „Přenést z CSV“.
2. **Vlastní endpoint** — do `<form id="lead-form" … data-endpoint="">` vložte URL,
   která přijímá `POST` s JSONem:

   ```json
   { "name": "…", "email": "…", "phone": "…", "objectType": "svj|skola|firma|jine", "message": "…" }
   ```

   Hodí se Formspree, Web3Forms, vlastní endpoint nebo PHP skript. Po úspěšném `2xx`
   se zobrazí potvrzení „Poptávka je odeslaná“.
3. **Bez serveru** — pokud není k dispozici ani jedno, připraví se e-mail s vyplněnými
   údaji (`mailto:`), takže se nikdy netváří, že se odeslalo něco, co se neodeslalo.

Součástí formuláře je skryté pole `company_website` (honeypot) — roboti ho vyplní,
skript takový požadavek tiše zahodí. Rozepsaný formulář se průběžně ukládá do
`localStorage`, takže se při obnovení stránky text neztratí; po odeslání se koncept
smaže.

## Úprava textů a designu

- **Texty**: přímo v `index.html` (čisté HTML, žádný šablonovací jazyk).
- **Barvy, typografie, rozestupy**: `src/styles.css` (CSS proměnné `--ink`, `--accent`, …).
- **Tailwind utility ve značkách**: fungují, ale musí se po úpravě přebuildovat.

Po jakékoli změně `index.html` nebo `src/*.css` spusťte:

```
node build.cjs
node pack.cjs
```

Tím se znovu vygeneruje `assets/css/site.css` a obnoví se `dist/`. Bez přebuildu
by se nové utility ve stránce neprojevily.

## Struktura stránky

1. Horní lišta (zákon, otevírací doba, telefon)
2. Hlavička s navigací a CTA „Vstupní zmapování“
3. Hero + vzorový výstup (dokument s připraveností 58 %)
4. 01 Legislativa — rizika, sankce, pojišťovna + co se prokazuje při kontrole
5. 02 Služby — tři fáze (zmapování, příprava na kontrolu, správa v čase)
6. 03 Rozsah VTZ — šablony všech druhů zařízení (tlak, plyn, elektro, zdvih)
7. 04 Pro koho — SVJ, školy, výrobní firmy
8. 05 Garance — lhůty a šest závazků
9. 06 Kontrola — pět otázek se skóre připravenosti (interaktivní) + odkaz na seznam
10. 07 Otázky — FAQ
11. 08 Poptávka — formulář + karta garanta
12. Patička + dialogová okna (ochrana údajů, disclaimer) + mobilní lišta

## Přístupnost a technické detaily

- Sémantické HTML, `skip-link`, popisky formulářů, `aria-*` u tabů, dialogů a chyb,
  `aria-current` u aktivní položky navigace.
- Ovládání klávesnicí, viditelný focus, respekt k `prefers-reduced-motion`.
- Bez cookies, bez analytiky, bez reklamních skriptů (veřejný web).
- Responzivní od 320 px výš, ověřeno na 360/390/768/1024/1440 px bez vodorovného posunu.
- Tisková verze (skrytá navigace a formulář) řešená přes `@media print`.
- Strukturovaná data: `ProfessionalService` + `FAQPage` (JSON-LD).
