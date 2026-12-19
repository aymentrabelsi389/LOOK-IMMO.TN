import React, { useState } from 'react';
import { MessageSquare, Calendar, Send, Check } from 'lucide-react';
import { Property, User } from '@/types';
import { CustomDatePicker, CustomTimePicker } from '@/components/ui/DateTimePicker';
import { useTranslation } from '@/hooks/useTranslation';

export type ContactTab = 'message' | 'appointment';

interface PropertyBookingFormProps {
  property: Property;
  contactTab: ContactTab;
  onContactTabChange: (tab: ContactTab) => void;
  user: User | null;
  onOpenAuth: () => void;
  onSendMessage: (data: { fullName: string; email: string; phone: string; subject: string; message: string; website?: string }) => Promise<void>;
  onBookAppointment: (data: {
    clientName: string; clientPhone: string; clientEmail: string; website?: string;
    propertyId: string; propertyTitle: string; date: string; time: string; message?: string;
  }) => Promise<void>;
}

const inputClass = 'w-full px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:border-brand-teal focus:ring-2 focus:ring-brand-teal/10 text-gray-900';

export const PropertyBookingForm: React.FC<PropertyBookingFormProps> = ({
  property,
  contactTab,
  onContactTabChange: setContactTab,
  user,
  onOpenAuth,
  onSendMessage,
  onBookAppointment
}) => {
  const { t } = useTranslation();
  const [contactForm, setContactForm] = useState({ message: '' });
  const [appointmentForm, setAppointmentForm] = useState({ date: '', time: '', message: '' });
  const [formSubmitted, setFormSubmitted] = useState(false);
  const [appointmentSubmitted, setAppointmentSubmitted] = useState(false);
  // Visitors don't need an account: they leave a name and a way to reach them.
  // website is a honeypot (hidden; bots fill it, the API rejects it).
  const [guest, setGuest] = useState({ name: '', phone: '', email: '', website: '' });

  const contact = user
    ? { name: user.name, email: user.email, phone: user.phone || '', website: '' }
    : guest;

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await onSendMessage({
        fullName: contact.name,
        email: contact.email,
        phone: contact.phone,
        subject: `${t('aboutPropertySubject')}: ${property.title}`,
        message: contactForm.message,
        website: contact.website
      });
      setFormSubmitted(true);
      setTimeout(() => setFormSubmitted(false), 3000);
      setContactForm({ message: '' });
    } catch (err) {
      console.error(err);
    }
  };

  const handleAppointmentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await onBookAppointment({
        clientName: contact.name,
        clientPhone: contact.phone,
        clientEmail: contact.email,
        website: contact.website,
        propertyId: property.id,
        propertyTitle: property.title,
        date: appointmentForm.date,
        time: appointmentForm.time,
        message: appointmentForm.message
      });
      setAppointmentSubmitted(true);
      setTimeout(() => setAppointmentSubmitted(false), 3000);
      setAppointmentForm({ date: '', time: '', message: '' });
    } catch (err) {
      console.error(err);
    }
  };

  // Logged in: who is sending. Guest: the fields to reach them. The message
  // API needs an email; a booking only needs the phone.
  const renderContactFields = (tab: 'message' | 'appointment') => user ? (
    <div className="bg-gray-50 rounded-xl p-3 mb-4">
      <p className="text-xs text-gray-500 mb-1">{t('loggedInAs')}</p>
      <p className="font-semibold text-gray-900">{user.name}</p>
      <p className="text-sm text-gray-600">{user.email}</p>
    </div>
  ) : (
    <>
      <div>
        <label htmlFor={`${tab}-guest-name`} className="block text-sm font-semibold text-gray-700 mb-2">{t('fullNameLabel')}</label>
        <input id={`${tab}-guest-name`} type="text" autoComplete="name" required minLength={2} maxLength={100}
          value={guest.name} onChange={(e) => setGuest({ ...guest, name: e.target.value })}
          placeholder={t('fullNamePlaceholder')} className={inputClass} />
      </div>
      <div>
        <label htmlFor={`${tab}-guest-phone`} className="block text-sm font-semibold text-gray-700 mb-2">{t('guestPhoneLabel')}</label>
        <input id={`${tab}-guest-phone`} type="tel" autoComplete="tel" inputMode="tel" required minLength={8} maxLength={25}
          pattern="[0-9+\-\s()]+" value={guest.phone} onChange={(e) => setGuest({ ...guest, phone: e.target.value })}
          placeholder={t('phonePlaceholder')} className={inputClass} />
      </div>
      <div>
        <label htmlFor={`${tab}-guest-email`} className="block text-sm font-semibold text-gray-700 mb-2">
          {tab === 'message' ? t('emailLabel') : t('emailOptionalLabel')}
        </label>
        <input id={`${tab}-guest-email`} type="email" autoComplete="email" required={tab === 'message'}
          value={guest.email} onChange={(e) => setGuest({ ...guest, email: e.target.value })}
          placeholder={t('emailPlaceholder')} className={inputClass} />
      </div>
      <div aria-hidden="true" style={{ opacity: 0, position: 'absolute', top: 0, left: 0, height: 0, width: 0, zIndex: -1, overflow: 'hidden' }}>
        <label htmlFor={`${tab}-website`}>Ne pas remplir</label>
        <input id={`${tab}-website`} type="text" name="website" tabIndex={-1} autoComplete="off"
          value={guest.website} onChange={(e) => setGuest({ ...guest, website: e.target.value })} />
      </div>
    </>
  );

  const signInLink = !user && (
    <p className="text-center text-sm text-gray-500">
      <button type="button" onClick={onOpenAuth} className="font-semibold text-brand-teal-dark hover:underline">
        {t('alreadyClientSignIn')}
      </button>
    </p>
  );

  return (
    <div id="property-contact" className="scroll-mt-24 bg-white rounded-2xl shadow-lg sticky top-24 max-h-[calc(100vh-7rem)] overflow-y-auto">
      {/* Tabs Header */}
      <div className="flex border-b border-gray-100">
        <button
          onClick={() => setContactTab('message')}
          className={`flex-1 py-4 px-4 text-sm font-semibold transition-all flex items-center justify-center gap-2 ${
            contactTab === 'message'
              ? 'text-brand-teal-dark border-b-2 border-brand-teal-dark bg-brand-teal/5'
              : 'text-gray-500 hover:text-gray-700 hover:bg-gray-50'
          }`}
        >
          <MessageSquare size={18} />
          {t('sendMessageTab')}
        </button>
        <button
          onClick={() => setContactTab('appointment')}
          className={`flex-1 py-4 px-4 text-sm font-semibold transition-all flex items-center justify-center gap-2 ${
            contactTab === 'appointment'
              ? 'text-brand-teal-dark border-b-2 border-brand-teal-dark bg-brand-teal/5'
              : 'text-gray-500 hover:text-gray-700 hover:bg-gray-50'
          }`}
        >
          <Calendar size={18} />
          {t('bookAppointmentTab')}
        </button>
      </div>

      <div className="p-6">
        <>
            {/* Tab: Message */}
            {contactTab === 'message' && (
              <form onSubmit={handleContactSubmit} className="space-y-4">
                {renderContactFields('message')}
                <div>
                  <label htmlFor="property-contact-message" className="block text-sm font-semibold text-gray-700 mb-2">
                    {t('yourMessageLabel')}
                  </label>
                  <textarea
                    id="property-contact-message"
                    value={contactForm.message}
                    onChange={(e) => setContactForm({ message: e.target.value })}
                    required
                    minLength={10}
                    rows={5}
                    placeholder={t('writeMessagePlaceholder')}
                    className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:border-brand-teal focus:ring-2 focus:ring-brand-teal/10 resize-none text-gray-900"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full bg-brand-teal-dark text-white py-3 rounded-xl font-semibold hover:bg-brand-dark transition shadow-md flex items-center justify-center gap-2"
                >
                  <Send size={18} />
                  {t('sendMessageButton')}
                </button>
                {formSubmitted && (
                  <div className="bg-green-50 border border-green-200 text-green-700 px-4 py-3 rounded-xl text-sm flex items-center gap-2">
                    <Check size={16} />
                    {t('messageSentSuccess')}
                  </div>
                )}
                {signInLink}
              </form>
            )}

            {/* Tab: Appointment */}
            {contactTab === 'appointment' && (
              <form onSubmit={handleAppointmentSubmit} className="space-y-4">
                {renderContactFields('appointment')}
                <div>
                  <label htmlFor="booking-apt-date" className="block text-sm font-semibold text-gray-700 mb-2">
                    {t('chooseDateLabel')}
                  </label>
                  <CustomDatePicker
                    id="booking-apt-date"
                    value={appointmentForm.date}
                    onChange={(date) => setAppointmentForm({ ...appointmentForm, date })}
                    required
                  />
                </div>
                <div>
                  <label htmlFor="booking-apt-time" className="block text-sm font-semibold text-gray-700 mb-2">
                    {t('chooseTimeLabel')}
                  </label>
                  <CustomTimePicker
                    id="booking-apt-time"
                    value={appointmentForm.time}
                    onChange={(time) => setAppointmentForm({ ...appointmentForm, time })}
                    required
                  />
                </div>
                <div>
                  <label htmlFor="booking-apt-message" className="block text-sm font-semibold text-gray-700 mb-2">
                    {t('messageOptionalLabel')}
                  </label>
                  <textarea
                    id="booking-apt-message"
                    value={appointmentForm.message}
                    onChange={(e) => setAppointmentForm({ ...appointmentForm, message: e.target.value })}
                    rows={3}
                    placeholder={t('appointmentMessagePlaceholder')}
                    className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:border-brand-teal focus:ring-2 focus:ring-brand-teal/10 resize-none text-gray-900"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full bg-brand-teal-dark text-white py-3 rounded-xl font-semibold hover:bg-brand-dark transition shadow-md flex items-center justify-center gap-2"
                >
                  <Calendar size={18} />
                  {t('bookNowButton')}
                </button>
                {appointmentSubmitted && (
                  <div className="bg-green-50 border border-green-200 text-green-700 px-4 py-3 rounded-xl text-sm flex items-center gap-2">
                    <Check size={16} />
                    {t('appointmentRequestedSuccess')}
                  </div>
                )}
                {signInLink}
              </form>
            )}
        </>
      </div>
    </div>
  );
};

