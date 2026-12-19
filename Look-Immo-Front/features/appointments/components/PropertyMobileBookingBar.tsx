import React from 'react';
import { Calendar } from 'lucide-react';
import { Property } from '@/types';
import Price from '@/components/common/Price';
import { useTranslation } from '@/hooks/useTranslation';

interface PropertyMobileBookingBarProps {
  property: Property;
  /** Agency WhatsApp number from site settings; the button is hidden without one. */
  whatsappNumber?: string;
  onBookVisit: () => void;
}

/**
 * Phones only: keeps "book a visit" and WhatsApp one tap away on a property
 * page. It takes the bottom menu's place (AppContent hides that menu here),
 * the usual pattern on listing pages.
 */
export const PropertyMobileBookingBar: React.FC<PropertyMobileBookingBarProps> = ({ property, whatsappNumber, onBookVisit }) => {
  const { t } = useTranslation();
  const digits = whatsappNumber?.replace(/[^0-9]/g, '');
  const whatsappHref = digits
    ? `https://wa.me/${digits}?text=${encodeURIComponent(t('whatsappPropertyMessage', { title: property.title.trim(), url: window.location.href }))}`
    : null;

  return (
    <div className="lg:hidden fixed bottom-0 inset-x-0 z-50 bg-white/95 backdrop-blur border-t border-gray-200 shadow-[0_-8px_30px_rgba(0,0,0,0.12)] pb-[env(safe-area-inset-bottom)]">
      <div className="flex items-center gap-3 px-4 h-[68px]">
        <div className="min-w-0 flex-1">
          {/* "/ Mois" goes on the label line so the amount itself never gets cut off. */}
          <p className="text-[11px] uppercase tracking-wide text-gray-500 font-semibold whitespace-nowrap">
            {t('priceLabel')}{property.listingType === 'rent' && ` ${t('perMonth')}`}
          </p>
          <p className="text-[15px] font-bold text-brand-dark whitespace-nowrap">
            <Price amount={property.price} priceType={property.priceType} fontSans />
          </p>
        </div>
        {whatsappHref && (
          <a href={whatsappHref} target="_blank" rel="noopener noreferrer" aria-label={t('whatsappAriaLabel')}
            className="shrink-0 w-12 h-12 rounded-xl bg-[#25D366] text-white flex items-center justify-center shadow-md">
            <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true">
              <path d="M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.8.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.21 3.08c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35zM12.04 21.5h-.01a9.4 9.4 0 0 1-4.79-1.31l-.34-.2-3.56.93.95-3.47-.22-.36a9.4 9.4 0 0 1-1.44-5.01c0-5.2 4.23-9.43 9.43-9.43 2.52 0 4.89.98 6.67 2.76a9.36 9.36 0 0 1 2.76 6.67c0 5.2-4.23 9.43-9.43 9.43zm8.02-17.45A11.27 11.27 0 0 0 12.04.72C5.79.72.7 5.8.7 12.06c0 2 .52 3.95 1.52 5.67L.6 23.28l5.68-1.49a11.3 11.3 0 0 0 5.75 1.47h.01c6.25 0 11.34-5.09 11.34-11.34 0-3.03-1.18-5.88-3.32-8.02z" />
            </svg>
          </a>
        )}
        {/* Short visible label leaves room for 7-digit prices on narrow phones. */}
        <button type="button" onClick={onBookVisit} aria-label={t('bookVisitButton')}
          className="shrink-0 h-12 px-3 rounded-xl bg-blue-600 text-white font-semibold flex items-center gap-2 shadow-md active:scale-[0.98] transition">
          <Calendar size={18} aria-hidden="true" />
          {t('bookVisitShort')}
        </button>
      </div>
    </div>
  );
};
