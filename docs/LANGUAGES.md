# Languages (English and বাংলা)

An **English | বাংলা** switch sits at the top right of the sign-in page and of every screen
(in the top bar, beside the notification bell). The choice is remembered in the browser
(`erp.language`) and applies at once, with no reload.

## How it works

- The screens are written in English. When Bangla is chosen, `apps/web/src/lib/i18n/translator.ts`
  replaces each piece of visible text, and the `placeholder`, `title`, `aria-label` and `alt`
  attributes, with its Bangla version from `dictionary/`. Choosing English puts the original text back.
- Text with a changing value is matched by pattern, for example `Invoice {0} issued`, and the
  value (number, name, code) is kept as it is.
- The Bangla dictionary is loaded only when Bangla is first chosen, so English users download nothing extra.
- `<html lang>` is set to `bn`, and a Bangla-capable font stack is used.

## What is not translated, on purpose

- Names, phone numbers, invoice and document numbers, GSTIN, amounts and dates entered or stored by users.
- Digits stay Western (0-9) so money and document numbers read the same in both languages.
- The printed invoice, receipt and agreement (a legal document in English).
- Anything with `translate="no"`, code and pre-formatted blocks, and text fields the user types in.
- Text that has no Bangla entry yet shows in English. Nothing breaks.

## Adding or fixing words

1. Find the English text: `pnpm --filter @erp/web i18n:missing` lists text on the screens with no Bangla yet
   (codes, sample values and printed-invoice labels in the list are expected).
2. Add `'English text': 'বাংলা'` to the matching file in `apps/web/src/lib/i18n/dictionary/` (`bn-01.ts` to `bn-13.ts`,
   all merged by `bn.ts`). Use `{0}`, `{1}` for values that stay as they are.
3. Run `pnpm --filter @erp/web test src/lib/i18n`.

## Adding another language

Add it to `languages.ts`, add `dictionary/<code>.ts` (same shape as `bn.ts`), and register it in
`dictionary/index.ts`. The switch lists every language in `languages.ts`.

## Review needed

The Bangla wording was prepared without a native-speaker review. Have someone at the client read through the
main screens (sign-in, dashboard, billing, payments, HR) and send back changes, which are one-line edits in the dictionary.
