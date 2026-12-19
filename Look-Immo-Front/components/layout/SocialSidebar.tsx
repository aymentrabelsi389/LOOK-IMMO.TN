import React from 'react';
import { SiteSettings } from '@/types';
import { useAdmin } from '@/features/admin/hooks/useAdmin';
import { FacebookIcon, InstagramIcon, WhatsAppIcon, whatsappUrl } from '@/components/ui/SocialIcons';

const SocialSidebar = ({ settings, hideOnMobile = false }: { settings: SiteSettings | null; hideOnMobile?: boolean }) => {
  const { isAdminOrAgent } = useAdmin();
  const isAdmin = isAdminOrAgent;

  if (!settings || !settings.socialMedia || isAdmin) return null;

  const socialLinks = {
    facebook: settings.socialMedia.facebook || '#',
    instagram: settings.socialMedia.instagram || '#',
    whatsapp: whatsappUrl(settings.socialMedia.whatsapp) || '#',
    phone: settings.phoneNumber ? `tel:${settings.phoneNumber}` : '#',
  };

  return (
    <div className={`fixed right-4 z-40 ${hideOnMobile ? 'hidden lg:flex' : 'flex'} flex-col space-y-3 transition-all duration-300 bottom-[calc(64px+16px+env(safe-area-inset-bottom))] lg:bottom-4`}>
      <a href={socialLinks.facebook} target="_blank" rel="noopener noreferrer" className="hidden lg:flex bg-[#1877F2] text-white w-12 h-12 rounded-full shadow-lg hover:shadow-2xl hover:scale-110 transition-all duration-300 items-center justify-center" title="Facebook" aria-label="Facebook">
        <FacebookIcon />
      </a>
      <a href={socialLinks.instagram} target="_blank" rel="noopener noreferrer" className="hidden lg:flex bg-gradient-to-br from-[#833AB4] via-[#E1306C] to-[#FD1D1D] text-white w-12 h-12 rounded-full shadow-lg hover:shadow-2xl hover:scale-110 transition-all duration-300 items-center justify-center" title="Instagram" aria-label="Instagram">
        <InstagramIcon />
      </a>
      <a href={socialLinks.whatsapp} target="_blank" rel="noopener noreferrer" className="bg-[#25D366] text-white w-12 h-12 rounded-full shadow-lg hover:shadow-2xl hover:scale-110 transition-all duration-300 flex items-center justify-center" title="WhatsApp" aria-label="WhatsApp">
        <WhatsAppIcon />
      </a>
    </div>
  );
};

export default SocialSidebar;
