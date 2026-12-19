import React from 'react';
import { Calendar } from 'lucide-react';
import { Property } from '@/types';
import Price from '@/components/common/Price';
import { useTranslation } from '@/hooks/useTranslation';
import { WhatsAppIcon, whatsappUrl } from '@/components/ui/SocialIcons';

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
  const whatsappHref = whatsappUrl(whatsappNumber,
    t('whatsappPropertyMessage', { title: property.title.trim(), url: window.location.href }));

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
            <WhatsAppIcon />
          </a>
        )}
        {/* Short visible label leaves room for 7-digit prices on narrow phones. */}
        <button type="button" onClick={onBookVisit} aria-label={t('bookVisitButton')}
          className="shrink-0 h-12 px-3 rounded-xl bg-brand-teal-dark text-white font-semibold flex items-center gap-2 shadow-md active:scale-[0.98] transition">
          <Calendar size={18} aria-hidden="true" />
          {t('bookVisitShort')}
        </button>
      </div>
    </div>
  );
};
