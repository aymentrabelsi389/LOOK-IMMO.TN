import React, { useState, useEffect, useRef } from 'react';
import { MapPin, ChevronDown } from 'lucide-react';
import {
  DEFAULT_MAX_PRICE, DEFAULT_MIN_PRICE, DEFAULT_MIN_BEDROOMS, DEFAULT_MIN_AREA,
} from '@/constants/filterConstants';

import FeaturedPropertiesSection from '@/features/properties/components/FeaturedPropertiesSection';
import NewPropertiesSection from '@/features/properties/components/NewPropertiesSection';
import PromotionLandsSection from '@/features/properties/components/PromotionLandsSection';
import NewsSection from '@/features/blog/components/NewsSection';
import { useSEO } from '@/hooks/useSEO';
import { useUI } from '@/context/UIContext';
import { useAuthStore } from '@/stores/useAuthStore';
import { useData } from '@/context/DataContext';
import { useTranslation } from '@/hooks/useTranslation';

import hero1 from '../photo-1613490493576-7fde63acd811.webp';
import hero2 from '../photo-1512917774080-9991f1c4c750.webp';
import hero3 from '../photo-1600585154340-be6161a56a0c.webp';

const heroImages = [
  hero1,
  hero2,
  hero3,
];

const HomePage = () => {
  useSEO({
    title: "Look Immo | Agence Immobilière de Prestige en Tunisie",
    description: "Look Immo est votre agence immobilière de prestige en Tunisie. Découvrez nos villas d'exception, appartements de luxe et terrains haut de gamme à vendre ou à louer."
  });

  const { handleNavigate: onNavigate, handleSearch: onSearch, setShowAuthModal } = useUI();
  const { properties, availableLocations, blogPosts, handleSelectBlogPost: onSelectPost, isLoading, handleSelectProperty: onSelectProperty } = useData();
  const { user, handleToggleFavorite } = useAuthStore();
  const { t } = useTranslation();
  const onToggleFavorite = (propertyId: string) =>
    handleToggleFavorite(propertyId, () => setShowAuthModal(true));
  const userRole = user?.role;

  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'buy' | 'rent'>('buy');
  const [showLocationDropdown, setShowLocationDropdown] = useState(false);
  const [forceShowAllLocations, setForceShowAllLocations] = useState(false);
  const [currentHeroIndex, setCurrentHeroIndex] = useState(0);
  const locationDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent | TouchEvent) => {
      if (
        locationDropdownRef.current &&
        !locationDropdownRef.current.contains(event.target as Node)
      ) {
        setShowLocationDropdown(false);
        setForceShowAllLocations(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("touchstart", handleClickOutside, { passive: true });
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("touchstart", handleClickOutside);
    };
  }, []);

  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentHeroIndex((prev) => (prev + 1) % heroImages.length);
    }, 5000);
    return () => clearInterval(interval);
  }, []);

  const handleSearch = () => {
    onSearch({
      query: searchQuery,
      listingType: activeTab === 'buy' ? 'sale' : 'rent',
      propertyType: 'all',
      isHotDeal: false,
      minPrice: DEFAULT_MIN_PRICE,
      maxPrice: DEFAULT_MAX_PRICE,
      minBedrooms: DEFAULT_MIN_BEDROOMS,
      minArea: DEFAULT_MIN_AREA,
      city: 'all',
    });
    onNavigate('listings');
  };

  const filteredLocations = (searchQuery.trim() === '' || forceShowAllLocations)
    ? availableLocations
    : availableLocations.filter(loc => loc.toLowerCase().includes(searchQuery.toLowerCase()));

  return (
    <div className="pb-[72px] lg:pb-0">
      {/* Hero Section */}
      <div className="relative h-[85vh] bg-brand-dark z-20">
        <div className="absolute inset-0">
          {heroImages.map((src, index) => {
            const isActive = index === currentHeroIndex;

            return (
              <img
                key={src}
                src={src}
                alt={`Hero property ${index + 1}`}
                loading={index === 0 ? 'eager' : 'lazy'}
                fetchPriority={index === 0 ? 'high' : 'low'}
                className={`absolute inset-0 w-full h-full object-cover object-[25%_center] md:object-[85%_center] transition-opacity duration-1000 ease-in-out ${
                  isActive ? 'opacity-85' : 'opacity-0'
                }`}
              />
            );
          })}
          {/* Balanced Dark Overlay for Readability */}
          <div className="absolute inset-0 bg-black/20"></div>
          <div className="absolute inset-0 bg-gradient-to-t from-brand-dark/60 via-brand-dark/10 to-transparent"></div>
        </div>

        <div className="relative max-w-[1440px] mx-auto px-4 h-full flex flex-col justify-center items-center">
          <div className="text-center mb-8">
            <h1 className="text-4xl md:text-7xl font-bold text-white mb-2 font-serif tracking-tight drop-shadow-2xl opacity-0 animate-fade-in-up">
              {t('heroTitlePrefix')}<span className="text-brand-teal italic"> {t('heroTitleHighlight')}</span>
            </h1>
            <p className="text-base md:text-xl text-gray-200 max-w-2xl mx-auto font-light leading-relaxed drop-shadow-lg opacity-0 animate-fade-in-up delay-100">
              {t('heroSubtitle')}
            </p>
          </div>

          {/* Search Widget */}
          <div className="w-full max-w-3xl bg-white/10 backdrop-blur-2xl rounded-3xl p-5 md:p-8 shadow-2xl border border-white/20 opacity-0 animate-fade-in-up delay-200 relative z-20">
            {/* Tabs - Centered */}
            <div className="flex justify-center mb-8">
              <div className="bg-brand-dark/50 rounded-full p-1.5 flex border border-white/10">
                {(['buy', 'rent'] as const).map((tab) => (
                  <button
                    key={tab}
                    onClick={() => setActiveTab(tab)}
                    className={`w-28 md:w-36 py-3 rounded-full text-sm md:text-base font-semibold transition-all duration-300 capitalize tracking-wide text-center ${activeTab === tab
                      ? 'bg-white text-brand-dark shadow-lg scale-105'
                      : 'text-gray-300 hover:text-white hover:bg-white/5'
                      }`}
                  >
                    {tab === 'buy' ? t('tabBuy') : t('tabRent')}
                  </button>
                ))}
              </div>
            </div>

            {/* Input Row */}
            <div className="flex flex-col md:flex-row gap-4 relative">
              {/* Location Search with Dropdown */}
              <div ref={locationDropdownRef} className="relative flex-1 group z-30 min-h-[70px]">
                <div className="absolute left-5 top-1/2 transform -translate-y-1/2 text-white pointer-events-none z-10">
                  <MapPin size={24} />
                </div>
                <input
                  type="text"
                  readOnly
                  placeholder={t('searchCityPlaceholder')}
                  className="absolute inset-0 w-full h-full bg-white/20 backdrop-blur-md text-white pl-14 pr-14 py-5 rounded-2xl border-2 border-white/30 focus:outline-none focus:border-brand-teal transition-all duration-300 white-placeholder text-lg shadow-lg cursor-pointer select-none"
                  value={searchQuery}
                  onClick={() => {
                    setForceShowAllLocations(true);
                    setShowLocationDropdown((prev) => !prev);
                  }}
                  autoComplete="off"
                />
                <button
                  type="button"
                  aria-label="Toggle location list"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-white/80 hover:text-white p-3 z-40 rounded-full transition-colors flex items-center justify-center cursor-pointer focus:outline-none"
                  onClick={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    setShowLocationDropdown((prev) => {
                      const next = !prev;
                      setForceShowAllLocations(next);
                      return next;
                    });
                  }}
                >
                  <ChevronDown size={22} className={`transition-transform duration-300 ${showLocationDropdown ? "rotate-180" : ""}`} />
                </button>

                {/* Search Dropdown */}
                {showLocationDropdown && (filteredLocations.length > 0) && (
                  <div className="absolute top-full left-0 right-0 mt-2 bg-white rounded-xl shadow-2xl border border-gray-100 z-50 overflow-hidden max-h-60 overflow-y-auto animate-fade-in-up">
                    {filteredLocations.map((loc, index) => (
                      <button
                        key={index}
                        className="w-full text-left px-6 py-4 hover:bg-brand-light flex items-center transition duration-150 border-b border-gray-50 last:border-0"
                        onClick={() => {
                          setSearchQuery(loc);
                          setForceShowAllLocations(false);
                          setShowLocationDropdown(false);
                        }}
                      >
                        <div className="bg-brand-teal/10 p-2 rounded-full mr-3 shadow-sm flex-shrink-0">
                          <MapPin size={16} className="text-brand-teal" />
                        </div>
                        <span className="text-brand-dark font-medium">{loc}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Search Button */}
              <button
                onClick={handleSearch}
                className="min-w-[170px] md:w-auto bg-brand-teal-dark hover:bg-brand-dark text-white font-bold px-10 py-5 rounded-2xl shadow-lg shadow-brand-teal/30 transform hover:scale-105 transition-all duration-300 flex items-center justify-center text-lg z-20"
              >
                {t('searchButton')}
              </button>
            </div>
          </div>
        </div>
      </div>

      <FeaturedPropertiesSection
        properties={properties}
        onSelectProperty={onSelectProperty}
        userRole={userRole}
        onToggleFavorite={onToggleFavorite}
        user={user}
        isLoading={isLoading}
        onViewAll={() => {
          onSearch({
            query: '',
            listingType: 'all',
            propertyType: 'all',
            minPrice: DEFAULT_MIN_PRICE,
            maxPrice: DEFAULT_MAX_PRICE,
            minBedrooms: DEFAULT_MIN_BEDROOMS,
            minArea: DEFAULT_MIN_AREA
          });
          onNavigate('listings');
        }}
      />

      <NewPropertiesSection
        properties={properties}
        onSelectProperty={onSelectProperty}
        userRole={userRole}
        onToggleFavorite={onToggleFavorite}
        user={user}
        isLoading={isLoading}
      />

      <PromotionLandsSection
        onSelectProperty={onSelectProperty}
        userRole={userRole}
        onToggleFavorite={onToggleFavorite}
        user={user}
      />

      <NewsSection blogPosts={blogPosts} onSelectPost={onSelectPost} />
    </div>
  );
};

export default HomePage;
