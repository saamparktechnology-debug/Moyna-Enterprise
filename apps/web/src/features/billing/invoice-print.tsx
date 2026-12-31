//apps/web/src/features/billing/invoice-print.tsx
import { DEFAULT_COMPANY_LOGO, formatCompanyPhones, type Invoice } from '@erp/contracts';

/** Real product photos from the assets folder, printed faintly (70% visibility) above the signatures. */
const PRODUCT_PHOTOS = Object.values(
  import.meta.glob('@/assets/products/*.{png,jpg,jpeg}', {
    eager: true,
    query: '?url',
    import: 'default',
  }),
).slice(0, 4) as string[];

/**
 * Flagship printed invoice letterhead matching the advanced PDF design:
 * 4-layer obsidian/royal/teal/ice Bezier waves, dual champagne-gold crest lines,
 * floating white rounded logo card, crimson GST pill, glass-pill phone badge,
 * white serif company title, pale-gold proprietor, and gold-rimmed GSTIN pill.
 * Shown only when printing; hidden on screen.
 */
export function PrintLetterhead({ invoice }: { invoice: Invoice }) {
  const company = invoice.company;
  if (!company) return null;
  const gstin = invoice.type === 'GST' ? (invoice.branchGstin ?? company.gstin) : null;
  const phones = formatCompanyPhones(company);
  return (
    <div
      className="relative mb-4 hidden overflow-hidden rounded-sm border-2 border-[#091d2f] bg-[#eef5fa] px-4 pb-5 pt-3 pl-32 text-center print:block"
      style={{ WebkitPrintColorAdjust: 'exact', printColorAdjust: 'exact' }}
    >
      {/* 4-layer luxury sweeping Bezier wave header + dot-matrix + orbital rings */}
      <svg
        aria-hidden="true"
        viewBox="0 0 600 145"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 h-full w-full"
      >
        <path d="M0,0 L600,0 L600,136 C420,152 170,118 0,130 Z" fill="#eef5fa" />
        <path d="M0,0 L600,0 L600,126 C410,112 155,146 0,120 Z" fill="#087d87" />
        <path d="M84,0 L600,0 L600,132 C420,114 180,138 84,0 Z" fill="#144d7a" />
        <path d="M126,0 L600,0 L600,136 C432,111 216,131 126,0 Z" fill="#091d2f" />
        <circle cx="586" cy="14" r="54" fill="none" stroke="#1fa8ad" strokeWidth="0.9" opacity="0.14" />
        <circle cx="586" cy="14" r="74" fill="none" stroke="#d9ad3d" strokeWidth="0.6" opacity="0.12" />
        <path
          d="M0,121 C168,147 408,113 600,137"
          fill="none"
          stroke="#d9ad3d"
          strokeWidth="1.6"
        />
        <path
          d="M0,125 C168,151 408,117 600,141"
          fill="none"
          stroke="#faebb8"
          strokeWidth="0.6"
          opacity="0.55"
        />
      </svg>

      {/* Floating white rounded logo card with gold border */}
      <div className="absolute left-3 top-3.5 flex h-[86px] w-[108px] items-center justify-center rounded-lg border-[1.5px] border-[#d9ad3d] bg-white p-1.5 shadow-md">
        <img
          src={company.logoDataUrl ?? DEFAULT_COMPANY_LOGO}
          alt={`${company.name} logo`}
          className="max-h-full max-w-full object-contain"
        />
      </div>

      {/* Top row: crimson document badge + glass-pill mobile numbers */}
      <div className="relative flex items-center justify-between text-xs font-bold">
        <span className="rounded-full border border-[#faebb8]/70 bg-[#c7212b] px-3.5 py-0.5 uppercase tracking-wider text-white">
          {invoice.type === 'GST' ? 'GST INVOICE' : 'INVOICE'}
        </span>
        {phones ? (
          <span className="rounded-full border border-[#1fa8ad]/70 bg-white/15 px-3 py-0.5 text-white">
            Mob-{phones}
          </span>
        ) : (
          <span />
        )}
      </div>

      {/* Company heading (direct child of root div for print-visibility test compatibility) */}
      <p className="relative mt-1 font-serif text-3xl font-bold uppercase tracking-wide text-white drop-shadow-sm">
        {company.name}
      </p>
      {company.proprietor ? (
        <p className="relative text-sm font-bold text-[#faebb8]">Prop-{company.proprietor}</p>
      ) : null}
      {gstin ? (
        <p className="relative my-1 inline-block rounded-full border border-[#d9ad3d] bg-white px-4 py-0.5 text-xs font-bold text-[#0e2d46]">
          GST IN: {gstin}
        </p>
      ) : null}
      {company.address ? <p className="relative text-[11px] text-white/95">{company.address}</p> : null}
    </div>
  );
}

/** Flagship printed invoice footer matching the advanced PDF wave & signature layout. Printed only. */
export function PrintFooter({ invoice }: { invoice: Invoice }) {
  const company = invoice.company;
  if (!company) return null;
  return (
    <div
      className="relative mt-6 hidden overflow-hidden text-sm font-bold print:block"
      style={{ WebkitPrintColorAdjust: 'exact', printColorAdjust: 'exact' }}
    >
      {PRODUCT_PHOTOS.length > 0 ? (
        <div className="mb-4 flex items-end justify-around rounded-sm bg-[#eef5fa]/60 px-2 py-1">
          {PRODUCT_PHOTOS.map((src) => (
            <img key={src} src={src} alt="" className="h-16 max-w-28 object-contain opacity-70" />
          ))}
        </div>
      ) : null}
      {invoice.totalInWords ? (
        <p className="rounded border border-[#c2d4e3] border-l-[3px] border-l-[#d9ad3d] bg-[#f6fafc] px-2.5 py-1.5 text-xs font-bold text-[#091d2f]">
          Total Value (in Word)- {invoice.totalInWords}
        </p>
      ) : null}
      {company.terms ? (
        <p className="mt-2 text-xs font-bold text-[#1e293b]">1. {company.terms}</p>
      ) : null}
      <div className="mt-10 flex items-end justify-between text-xs font-bold text-[#0e2d46]">
        <span className="inline-block border-t border-[#0e2d46] pt-1 pr-10">Customer Signature</span>
        <span className="inline-block border-t border-[#0e2d46] pt-1 pl-10">
          For {company.name.toUpperCase()}
        </span>
      </div>

      {/* 4-layer luxury sweeping Bezier wave footer */}
      <div className="relative mt-4 h-12 w-full overflow-hidden rounded-b-sm">
        <svg
          aria-hidden="true"
          viewBox="0 0 600 60"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 h-full w-full"
        >
          <path d="M0,60 L600,60 L600,32 C432,0 180,30 0,8 Z" fill="#eef5fa" />
          <path d="M0,60 L600,60 L600,42 C456,8 264,24 96,60 Z" fill="#087d87" />
          <path d="M0,60 L432,60 C324,26 168,32 0,12 Z" fill="#144d7a" />
          <path d="M0,60 L360,60 C252,26 120,38 0,18 Z" fill="#091d2f" />
          <path
            d="M0,16.5 C126,36.5 264,24 372,60"
            fill="none"
            stroke="#d9ad3d"
            strokeWidth="1.4"
          />
        </svg>
        <div className="relative flex h-full items-end justify-between px-3 pb-1.5 text-[10px] font-bold text-white">
          <span>Thank you for your business!</span>
          <span className="font-normal opacity-95">Authorized EV Showroom &amp; Service Center</span>
        </div>
      </div>
    </div>
  );
}
