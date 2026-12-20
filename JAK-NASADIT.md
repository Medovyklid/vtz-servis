# Jak web dostat na internet (aby odkaz fungoval i s vypnutým počítačem)

Web je hotový statický web — žádný server, databáze ani PHP. To znamená, že ho stačí
**jednou nahrát na hosting** a od té chvíle běží na cizím počítači (24/7). Váš počítač
může být vypnutý, odkaz bude fungovat pořád.

Vše, co se nahrává, je připravené ve složce **`dist/`**. Stejný obsah je i v ZIPu
**`vtz-servis-web.zip`**.

Cílová adresa: **<https://vtz-servis.netlify.app>** (původní zavedená adresa
by měla přesměrovat na novou — viz poslední sekce).

## Aktuální stav (20. 11. 2026) — NASAZENO

- Nový web běží na **<https://vtz-servis.netlify.app>** (site_id
  `430219cd-8a36-4f29-afb1-3521f0f05b0b`, tým `bistrosvehlovka`).
- Stará adresa **<https://vtz-audit-servis.netlify.app>** vrací **301** na novou
  (soubor `_redirects` v kořeni starého webu).
- Poptávkový formulář `poptavka` je detekovaný a funkční (ověřeno testovým
  odesláním, testová položka smazána). Příjem nastavíte v Netlify:
  **Forms → poptavka → Form notifications → Email notification**.
- **Důležité:** u nově vytvořeného webu přes API bývá `ignore_html_forms: true`
  a formulář se nenačte. Oprava přes API:
  `PATCH /sites/{site_id}` s `{"processing_settings":{"html":{"pretty_urls":true},"ignore_html_forms":false}}`,
  poté znovu nasadit. Případně v UI: Forms → Enable form detection → redeploy.
- Nasazení z této složky: `node build.cjs && node pack.cjs`, pak s tokenem v env
  `NETLIFY_AUTH_TOKEN` spusťte `node tools/deploy-netlify.cjs`.

---

## Varianta A — Netlify (zdarma, 2 minuty, doporučeno)

Výhody: zdarma, HTTPS samo, poptávkový formulář funguje bez programování
(poptávky se ukládají do administrace Netlify), vlastní doména zdarma k napojení.

1. Otevřete **<https://app.netlify.com/drop>**.
2. Přetáhněte myší **celou složku `dist`** do okna prohlížeče (ne ZIP, ne jednotlivé soubory).
3. Za 10–20 sekund se objeví odkaz typu `https://nazev-123.netlify.app` — web už běží.
4. **Hned se přihlaste** („Sign up" — stačí e-mail, Google nebo GitHub) a web si nárokujte.
   Nenárokovaný web Netlify po chvíli smaže.
5. V administraci: **Site configuration → Change site name** → `vtz-servis`
   → adresa bude `https://vtz-servis.netlify.app`. Tuhle adresu můžete posílat.
6. **Formulář**: poprvé se objeví v menu **Forms** až po prvním odeslání (sami si pošlete
   testovací poptávku). Pak zapněte přeposílání:
   **Forms → Form notifications → Add notification → Email notification** a vložte
   e-mail, na který mají poptávky chodit (schránku ještě založíte).
7. **Vlastní doména** (volitelně, např. `vtz-servis.cz`): **Domain management → Add a domain**
   a podle návodu nastavte u registrátora DNS. HTTPS se zapne samo.

Aktualizace webu později: **Deploys → Drag and drop** a přetáhnout `dist` znovu.

> Pozn.: soubor `_headers` (bezpečnostní hlavičky a cache) Netlify použije automaticky.
> Soubor `.htaccess` je pro Apache hosting — Netlify ho ignoruje, ničemu nevadí.
> Administrace (`admin.html`) je na adrese `https://vtz-servis.netlify.app/admin.html`.
> Není v indexu vyhledávačů (`noindex`) a data drží v prohlížeči návštěvníka.

---

## Varianta B — Cloudflare Pages (zdarma, nejrychlejší síť)

1. <https://dash.cloudflare.com> → **Workers & Pages → Create → Pages → Upload assets**.
2. Nahrajte obsah složky `dist` (nebo ZIP) a potvrďte **Deploy**.
3. Adresa bude `https://vtz-servis.pages.dev`.

Formulář tu nemá serverovou obsluhu — po odeslání se otevře e-mailová aplikace
s předvyplněnou poptávkou (funguje to, jen to chce jeden klik navíc).
Pokud chcete přímé odesílání, použijte **Formspree** nebo **Web3Forms** (viz níže).

---

## Varianta C — klasický český hosting (Wedos, Forpsi, Active24, Savana…)

1. Přihlaste se do administrace hostingu (FTP nebo webový správce souborů).
2. Nahrajte **obsah** složky `dist` do kořene webu (`www`, `public_html` nebo `web`).
3. Soubor `.htaccess` nechte nahrát také — zařídí HTTPS přesměrování, cache a 404.
4. Hotovo, web běží na vaší doméně.

Výhoda: česká faktura a podpora. Nevýhoda: platí se (řádově 50–150 Kč/měsíc)
a formulář je potřeba dořešit (PHP skript nebo Formspree).

---

## Formulář — tři režimy (web si vybere sám)

| Režim | Kdy nastane | Co se stane |
| --- | --- | --- |
| **Netlify Forms** | web běží na Netlify (atribut `data-netlify`) | poptávka se uloží do Netlify + přijde e-mail |
| **Vlastní endpoint** | v `<form … data-endpoint="https://…">` je URL | odešle se POST s JSONem |
| **Bez serveru** | nikde nic není (např. Cloudflare, FTP) | otevře se e-mail s předvyplněnou poptávkou |

Pro Formspree/Web3Forms stačí do `index.html` najít `<form id="lead-form"` a vyplnit:

```html
data-endpoint="https://formspree.io/f/vas-kod"
```

a znovu nahrát web. Poptávky pak můžete přenést do administrace přes
**Poptávky → Přenést z CSV** (CSV stáhnete ze svého formulářového serveru).

---

## Po nasazení: nastavit skutečnou adresu (1 příkaz)

V `<head>` jsou připravené `canonical`, `og:url`, `og:image`, `twitter:image`,
`robots.txt` a `sitemap.xml`. Jakmile znáte finální adresu, přepište je jedním krokem:

```
node set-domain.cjs https://vtz-servis.netlify.app
node pack.cjs
```

a nahrajte `dist` znovu.

---

## Starou adresu přesměrovat na novou

Původní zavedená adresa obsahuje v názvu nežádoucí slovo.
Na Netlify ji ponechte jako samostatný web a přidejte přesměrování — buď pomocí
souboru `_redirects` v kořeni starého webu:

```
/*  https://vtz-servis.netlify.app/:splat  301!
```

nebo v `netlify.toml`:

```toml
[[redirects]]
  from = "/*"
  to = "https://vtz-servis.netlify.app/:splat"
  status = 301
  force = true
```

Tak se kdokoliv, kdo má starý odkaz, automaticky dostane na novou adresu.

---

## Co ještě musíte doplnit PŘED tím, než odkaz pošlete lidem

1. **Bankovní účet / IBAN** — v administraci (Nastavení), aby se na faktuře vykreslila QR Platba.
2. **Netlify Forms** → `poptavka` → Form notifications nastavit na `vztservis@seznam.cz`.

Telefon **+420 774 726 995** (Miroslav Baláž) a e-mail **vztservis@seznam.cz** už jsou
doplněné ve všech zdrojích: horní lišta, hero (vč. tlačítka „Nezávazně konzultovat
situaci"), FAQ, formulář, patička, mobilní lišta, 404, kontrolní seznam a JSON-LD.

Fakturační údaje (IČO `24506478`, adresa, spisová značka) jsou už doplněné dle ARES.

> Právní texty (zásady ochrany osobních údajů, disclaimer) jsou připravené jako obecný
> základ. Před spuštěním je vhodné je nechat zkontrolovat.
