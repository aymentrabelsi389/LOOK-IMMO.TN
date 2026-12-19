
import React, { useState } from 'react';
import { 
  CalendarDays, Search, Calendar, 
  Check, X, Trash2, List, Phone, Mail, Building2, Clock, MessageSquare,
  History, Edit2, MapPin
} from 'lucide-react';
import { Appointment, User, Property } from '@/types';
import { appointmentsAPI } from '@/services/api';
import AppointmentsCalendarModal from './AppointmentsCalendarModal';
import ClientAppointmentsHistoryModal from './ClientAppointmentsHistoryModal';
import { EditAppointmentModal } from '@/features/appointments/modals/EditAppointmentModal';
import { useConfirm } from '@/context/ConfirmContext';
import { useAuthStore } from '@/stores/useAuthStore';
import { notify } from '@/services/notificationStore';
import CustomDropdown from '@/components/ui/CustomDropdown';
import Pagination from '@/components/ui/Pagination';
import Price from '@/components/common/Price';

interface AppointmentsManagementProps {
  appointments: Appointment[];
  setAppointments: React.Dispatch<React.SetStateAction<Appointment[]>>;
  users: User[];
  properties: Property[];
  currentUser?: User | null;
}

const AppointmentsManagement = ({
  appointments,
  setAppointments,
  users,
  properties,
  currentUser
}: AppointmentsManagementProps) => {
  const { confirm } = useConfirm();
  const authUser = useAuthStore(state => state.user);
  const effectiveUser = currentUser || authUser || ({ role: 'admin' } as User);

  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'created-desc' | 'created-asc' | 'scheduled-desc' | 'scheduled-asc'>('created-desc');
  const [showCalendar, setShowCalendar] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage] = useState(10);
  const [showAll, setShowAll] = useState(false);
  const [historyAppointment, setHistoryAppointment] = useState<Appointment | null>(null);

  // Edit Appointment State
  const [editingAppointment, setEditingAppointment] = useState<Appointment | null>(null);
  const [editAdditionalProps, setEditAdditionalProps] = useState<string[]>([]);
  const [editErrors, setEditErrors] = useState<Record<string, string>>({});
  const [editForm, setEditForm] = useState({
    date: '',
    time: '',
    message: '',
    propertyId: '',
    status: '',
    clientName: '',
    clientPhone: ''
  });

  const parseNotes = (raw: string | undefined): { propertyIds: string[]; userNotes: string } => {
    if (!raw) return { propertyIds: [], userNotes: '' };
    const m = raw.match(/^\[PROPS:([^\]]*)\](.*)/s);
    if (m) {
      const ids = m[1].split(',').map(s => s.trim()).filter(Boolean);
      return { propertyIds: ids, userNotes: m[2].trimStart() };
    }
    return { propertyIds: [], userNotes: raw };
  };

  const getPropertySubDetails = (p?: Property) => {
    if (!p) return null;
    const isLand = p.type === 'land';

    // Format Location cleanly without duplicates
    const city = p.location?.city?.trim() || '';
    const address = p.location?.address?.trim() || '';
    let location = '';
    if (city && address) {
      if (city.toLowerCase() === address.toLowerCase()) {
        location = city;
      } else if (address.toLowerCase().includes(city.toLowerCase())) {
        location = address;
      } else if (city.toLowerCase().includes(address.toLowerCase())) {
        location = city;
      } else {
        location = `${city} - ${address}`;
      }
    } else {
      location = city || address || '';
    }

    // Format Area (how much square / m²)
    const area = p.features?.area && p.features.area > 0 ? `${p.features.area} m²` : null;

    // Format Price / m2 for land
    const isPerM2 = p.priceType === 'per_m2' || (!p.priceType && (p.price || 0) < 20_000);
    const priceVal = isLand
      ? (isPerM2 ? p.price : (p.features?.area && p.features.area > 0 ? Math.round(p.price / p.features.area) : p.price))
      : p.price;

    return {
      location,
      area,
      priceVal,
      isLand
    };
  };

  const getDisplayProperties = (apt: Appointment) => {
    const list: { id: string; title: string; property?: Property }[] = [];
    
    // Add primary property if it exists
    if (apt.propertyId) {
      const primaryProp = properties?.find(p => p.id === apt.propertyId);
      if (primaryProp) {
        list.push({ id: primaryProp.id, title: primaryProp.title, property: primaryProp });
      } else if (apt.propertyTitle) {
        const foundByTitle = properties?.find(p => p.title.toLowerCase() === apt.propertyTitle?.toLowerCase());
        list.push({ id: apt.propertyId, title: apt.propertyTitle, property: foundByTitle });
      }
    } else if (apt.propertyTitle && apt.propertyTitle !== 'Propriété inconnue') {
      const foundByTitle = properties?.find(p => p.title.toLowerCase() === apt.propertyTitle?.toLowerCase());
      list.push({ id: foundByTitle?.id || 'unknown-id', title: apt.propertyTitle, property: foundByTitle });
    }

    // Add secondary properties
    const { propertyIds } = parseNotes(apt.notes || apt.message || '');
    propertyIds.forEach(pid => {
      if (pid === apt.propertyId || list.some(p => p.id === pid)) return;
      const prop = properties?.find(p => p.id === pid);
      if (prop) {
        list.push({ id: prop.id, title: prop.title, property: prop });
      }
    });

    if (list.length === 0) {
      list.push({ id: 'none', title: 'Propriété inconnue' });
    }

    return list;
  };

  const getDisplayData = (apt: Appointment) => {
    const user = users?.find(u => u.id === apt.userId);
    const property = properties?.find(p => p.id === apt.propertyId);
    const { userNotes } = parseNotes(apt.notes || apt.message || '');

    return {
      userName: apt.clientName || apt.userName || user?.name || 'Utilisateur inconnu',
      userEmail: apt.clientEmail || user?.email || '',
      userPhone: apt.clientPhone || user?.phone || '',
      propertyTitle: apt.propertyTitle || property?.title || 'Propriété inconnue',
      userNotes
    };
  };

  // Filter appointments by search query
  const filteredAppointments = appointments.filter(apt => {
    const data = getDisplayData(apt);
    const props = getDisplayProperties(apt);
    const propsMatch = props.some(p => {
      const titleMatch = p.title.toLowerCase().includes(searchQuery.toLowerCase());
      const cityMatch = p.property?.location?.city?.toLowerCase().includes(searchQuery.toLowerCase());
      const addressMatch = p.property?.location?.address?.toLowerCase().includes(searchQuery.toLowerCase());
      return titleMatch || cityMatch || addressMatch;
    });
    
    // Normalize phone numbers (remove all non-digit characters) to allow spaces, dashes, etc.
    const cleanPhone = data.userPhone.replace(/\D/g, '');
    const cleanQuery = searchQuery.replace(/\D/g, '');
    const phoneMatch = cleanQuery !== '' && cleanPhone.includes(cleanQuery);

    return data.userName.toLowerCase().includes(searchQuery.toLowerCase()) || phoneMatch || propsMatch;
  });

  // Sort appointments
  const sortedAppointments = [...filteredAppointments].sort((a, b) => {
    const aCreated = new Date(a.createdAt || 0).getTime();
    const bCreated = new Date(b.createdAt || 0).getTime();
    switch (sortBy) {
      case 'created-asc': return aCreated - bCreated;
      case 'scheduled-desc': return new Date(b.date).getTime() - new Date(a.date).getTime();
      case 'scheduled-asc': return new Date(a.date).getTime() - new Date(b.date).getTime();
      case 'created-desc': default: return bCreated - aCreated;
    }
  });

  const totalPages = Math.ceil(sortedAppointments.length / itemsPerPage);
  const paginatedAppointments = showAll ? sortedAppointments : sortedAppointments.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  const formatNotes = (propertyIds: string[], userNotes: string): string => {
    const valid = propertyIds.filter(Boolean);
    if (valid.length === 0) return userNotes;
    return `[PROPS:${valid.join(',')}] ${userNotes}`;
  };

  const openEditAppointment = (apt: Appointment) => {
    setEditingAppointment(apt);
    const d = new Date(apt.date);
    const year = d.getUTCFullYear();
    const month = String(d.getUTCMonth() + 1).padStart(2, '0');
    const day = String(d.getUTCDate()).padStart(2, '0');
    const dateStr = `${year}-${month}-${day}`;

    const rawNotes = apt.notes || apt.message || '';
    const { propertyIds, userNotes } = parseNotes(rawNotes);
    setEditAdditionalProps(propertyIds);

    setEditForm({
      date: dateStr,
      time: apt.time || '',
      message: userNotes,
      propertyId: apt.propertyId || '',
      status: apt.status || 'pending',
      clientName: apt.clientName || apt.userName || '',
      clientPhone: apt.clientPhone || apt.userPhone || ''
    });
    setEditErrors({});
  };

  const saveEditAppointment = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!editForm.clientName || editForm.clientName.trim().length < 2)
      errs.clientName = 'Le nom du client est obligatoire.';
    if (!editForm.clientPhone || editForm.clientPhone.replace(/\D/g, '').length === 0)
      errs.clientPhone = 'Veuillez renseigner un numéro de téléphone.';
    else if (editForm.clientPhone.replace(/\D/g, '').length < 8)
      errs.clientPhone = 'Le numéro doit contenir au moins 8 chiffres.';
    if (!editForm.date) errs.date = 'Veuillez saisir une date.';

    setEditErrors(errs);
    if (Object.keys(errs).length > 0) {
      notify.error('Veuillez corriger les champs en rouge.');
      return;
    }

    if (editingAppointment) {
      try {
        const serializedNotes = formatNotes(editAdditionalProps, editForm.message);
        const updatePayload: Partial<Appointment> = {
          clientName: editForm.clientName,
          clientPhone: editForm.clientPhone,
          date: editForm.date,
          time: editForm.time || undefined,
          propertyId: editForm.propertyId || undefined,
          status: editForm.status as Appointment['status'],
          notes: serializedNotes,
          message: serializedNotes
        };

        const updatedApt = await appointmentsAPI.update(editingAppointment.id, updatePayload);
        setAppointments(prev => prev.map(apt => apt.id === editingAppointment.id ? { ...apt, ...updatedApt, ...updatePayload } : apt));
        setEditingAppointment(null);
        setEditAdditionalProps([]);
        setEditErrors({});
        notify.success('Rendez-vous mis à jour avec succès !');
      } catch (err) {
        console.error('Failed to update appointment:', err);
        notify.error('Erreur lors de la mise à jour du rendez-vous.');
      }
    }
  };

  const handleUpdateStatus = async (id: string, newStatus: Appointment['status']) => {
    try {
      await appointmentsAPI.update(id, { status: newStatus });
      setAppointments(prev => prev.map(apt =>
        apt.id === id ? { ...apt, status: newStatus } : apt
      ));
    } catch (error) {
      console.error("Failed to update appointment status:", error);
    }
  };

  const handleDelete = async (id: string) => {
    const confirmed = await confirm({
      title: 'Supprimer le rendez-vous ?',
      message: 'Êtes-vous sûr de vouloir supprimer définitivement ce rendez-vous ? Cette action est irréversible.',
      confirmText: 'Supprimer',
      cancelText: 'Annuler',
      variant: 'danger'
    });
    if (confirmed) {
      try {
        await appointmentsAPI.delete(id);
        setAppointments(prev => prev.filter(apt => apt.id !== id));
      } catch (error) {
        console.error("Failed to delete appointment:", error);
      }
    }
  };

  const formatDate = (dateStr: string) => {
    const d = new Date(dateStr);
    const day = d.getUTCDate();
    const monthNames = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
    const month = monthNames[d.getUTCMonth()];
    const year = d.getUTCFullYear();
    return `${day} ${month} ${year}`;
  };

  const pendingCount = appointments.filter(apt => apt.status === 'pending').length;

  return (
    <>
      <div className="space-y-6 animate-fade-in-up">
      {/* Header Section */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 relative z-30">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 leading-tight">Rendez-vous</h1>
          <p className="text-sm text-gray-500 mt-1">Gérez les visites et rendez-vous planifiés</p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full md:w-auto">
          <div className="flex items-center space-x-2 px-5 py-2.5 bg-yellow-50 rounded-xl border border-yellow-100 shadow-sm">
            <CalendarDays size={18} className="text-yellow-500" />
            <span className="text-xs font-black text-yellow-600 uppercase tracking-widest">{pendingCount} En attente</span>
          </div>

          <button
            onClick={() => setShowCalendar(true)}
            className="flex items-center justify-center gap-2 bg-brand-dark text-white px-5 py-2.5 rounded-xl hover:bg-brand-teal transition shadow-sm text-xs font-black uppercase tracking-widest"
          >
            <Calendar size={18} />
            Calendrier
          </button>

          <CustomDropdown
            value={sortBy}
            onChange={(val) => setSortBy(val as 'created-desc' | 'created-asc' | 'scheduled-desc' | 'scheduled-asc')}
            options={[
              { value: 'created-desc', label: '📅 Reçu le (Récent)' },
              { value: 'created-asc', label: '📅 Reçu le (Ancien)' },
              { value: 'scheduled-desc', label: '🗓 Prévu le (Récent)' },
              { value: 'scheduled-asc', label: '🗓 Prévu le (Ancien)' }
            ]}
            triggerClassName="w-full sm:w-[220px] flex items-center justify-between gap-3 px-4 py-2.5 border border-gray-200 rounded-xl focus:outline-none focus:border-brand-teal focus:ring-4 focus:ring-brand-teal/10 shadow-sm text-xs font-bold text-gray-600 cursor-pointer hover:border-brand-teal/50 transition bg-white"
            menuClassName="absolute right-0 z-[60] mt-2 w-full sm:w-[220px] bg-white border border-gray-100 rounded-2xl shadow-lg py-2 overflow-y-auto max-h-60 animate-fade-in-up"
            optionClassName="w-full flex items-center justify-between px-4 py-2 text-left text-xs font-bold text-gray-600 hover:bg-gray-50 transition-colors"
            optionUnselectedClassName=""
          />
        </div>
      </div>

      {/* Search Bar */}
      <div className="relative">
        <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 text-gray-400" size={20} />
        <input
          type="text"
          placeholder="Rechercher par nom, téléphone ou propriété..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="w-full pl-12 pr-4 py-3.5 bg-white border border-gray-100 rounded-2xl shadow-sm focus:outline-none focus:border-brand-teal transition-all outline-none"
        />
      </div>

      {/* Main Container */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        {sortedAppointments.length === 0 ? (
          <div className="p-20 text-center">
            <div className="flex flex-col items-center justify-center max-w-sm mx-auto">
              <CalendarDays size={64} className="text-gray-100 mb-6" />
              <h3 className="text-xl font-black text-gray-900 mb-2">Aucun rendez-vous</h3>
              <p className="text-gray-500 text-sm">Les demandes de visites de vos clients apparaîtront ici.</p>
            </div>
          </div>
        ) : (
          <>
            {/* Desktop Table View */}
            <div className="hidden 2xl:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-gray-50/50">
                  <tr className="border-b border-gray-100 text-[10px] font-black text-gray-400 uppercase tracking-widest">
                    <th className="px-8 py-5">Utilisateur</th>
                    <th className="px-6 py-5">Propriété</th>
                    <th className="px-6 py-5">Date & Heure</th>
                    <th className="px-6 py-5">Statut</th>
                    <th className="px-8 py-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {paginatedAppointments.map((apt, index) => {
                    const data = getDisplayData(apt);
                    return (
                      <tr
                        key={apt.id}
                        className={`group hover:bg-blue-50/30 transition-all duration-200 cursor-default opacity-0 animate-fade-in-up ${apt.status === 'pending' ? 'bg-yellow-50/30' : ''}`}
                        style={{ animationDelay: `${index * 50}ms` }}
                      >
                        <td className="px-8 py-5">
                          <div className="flex items-center">
                            <div className="w-10 h-10 rounded-xl bg-gray-100 flex items-center justify-center border border-gray-200 text-gray-400 group-hover:bg-white group-hover:shadow-sm transition-all font-black text-xs">
                              {data.userName.charAt(0)}
                            </div>
                            <div className="ml-4">
                              <div className="font-black text-gray-900 group-hover:text-brand-dark transition-colors">{data.userName}</div>
                              {data.userEmail && data.userEmail.trim() !== '' && (
                                <div className="text-[11px] text-gray-400 font-semibold flex items-center gap-1.5 mt-0.5">
                                  <Mail size={12} className="text-brand-teal shrink-0" /> {data.userEmail}
                                </div>
                              )}
                              {data.userPhone && (
                                <a 
                                  href={`tel:${data.userPhone}`}
                                  className="text-xs text-gray-500 font-semibold flex items-center gap-1.5 mt-1 hover:text-brand-teal transition-colors tracking-wide"
                                >
                                  <Phone size={12} className="text-brand-teal shrink-0" /> {data.userPhone}
                                </a>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-5">
                          <div className="space-y-2 max-w-[280px]">
                            {getDisplayProperties(apt).map((prop, idx) => {
                              const details = getPropertySubDetails(prop.property);
                              const location = details?.location;
                              const area = details?.area;
                              const priceVal = details?.priceVal;
                              const isLand = details?.isLand;

                              return (
                                <div key={prop.id + '-' + idx} className="flex items-start gap-2">
                                  <div className="w-5 h-5 rounded-full bg-gray-100 flex items-center justify-center text-gray-400 flex-shrink-0 mt-0.5">
                                    <Building2 size={11} className="text-gray-500" />
                                  </div>
                                  <div className="min-w-0 flex-1">
                                    <span className="block text-xs font-bold text-gray-800 truncate" title={prop.title}>
                                      {prop.title}
                                    </span>
                                    {(location || area || priceVal) && (
                                      <span className="block text-[11px] text-gray-500 font-semibold truncate mt-0.5">
                                        {location && <span>{location}</span>}
                                        {location && area ? <span className="text-gray-400 font-normal"> • </span> : null}
                                        {area && <span>{area}</span>}
                                        {(location || area) && priceVal ? <span className="text-gray-400 font-normal"> • </span> : null}
                                        {priceVal ? (
                                          <Price 
                                            amount={priceVal} 
                                            priceType={isLand ? 'per_m2' : undefined} 
                                            fontSans={true}
                                            className="text-gray-500 font-semibold text-[11px]" 
                                          />
                                        ) : null}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                            {data.userNotes && (
                              <div className="mt-2 text-[11px] text-gray-500 bg-gray-50 rounded-xl p-2 border border-gray-100/60 max-w-[240px] italic flex items-start gap-1.5 leading-relaxed shadow-sm">
                                <MessageSquare size={12} className="text-brand-teal/80 mt-0.5 flex-shrink-0" />
                                <span className="line-clamp-2" title={data.userNotes}>"{data.userNotes}"</span>
                              </div>
                            )}
                          </div>
                        </td>
                        <td className="px-6 py-5">
                          <div className="space-y-1">
                            <div className="flex items-center text-[10px] font-black text-gray-500 uppercase tracking-widest">
                              <Calendar size={14} className="mr-2 text-brand-teal" />
                              {formatDate(apt.date)}
                            </div>
                            <div className="flex items-center text-[10px] font-black text-gray-400 uppercase tracking-widest">
                              <Clock size={14} className="mr-2 text-gray-300" />
                              {apt.time}
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-5">
                          <div className={`inline-flex items-center px-3 py-1.5 rounded-lg text-[9px] font-black uppercase tracking-widest border ${
                            apt.status === 'accepted' ? 'bg-green-50 text-green-700 border-green-200' :
                            apt.status === 'rejected' ? 'bg-red-50 text-red-700 border-red-200' :
                            'bg-amber-50 text-amber-800 border-amber-200'
                          }`}>
                            <span className={`w-1.5 h-1.5 rounded-full mr-2 ${
                              apt.status === 'accepted' ? 'bg-green-500' :
                              apt.status === 'rejected' ? 'bg-red-500' :
                              'bg-yellow-500'
                            }`}></span>
                            {apt.status === 'accepted' ? 'Confirmé' : apt.status === 'rejected' ? 'Annulé' : 'En attente'}
                          </div>
                        </td>
                        <td className="px-8 py-5 text-right">
                          <div className="flex items-center justify-end gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                            {apt.status === 'pending' && (
                              <>
                                <button
                                  onClick={() => handleUpdateStatus(apt.id, 'accepted')}
                                  className="p-2.5 bg-white border border-gray-200 text-green-500 rounded-xl hover:shadow-sm transition-all"
                                  title="Confirmer"
                                >
                                  <Check size={18} />
                                </button>
                                <button
                                  onClick={() => handleUpdateStatus(apt.id, 'rejected')}
                                  className="p-2.5 bg-white border border-gray-200 text-red-400 rounded-xl hover:text-red-600 hover:shadow-sm transition-all"
                                  title="Refuser"
                                >
                                  <X size={18} />
                                </button>
                              </>
                            )}
                            <button
                              onClick={() => openEditAppointment(apt)}
                              className="p-2.5 bg-white border border-gray-200 text-gray-400 rounded-xl hover:text-brand-teal hover:border-brand-teal/30 hover:shadow-sm transition-all"
                              title="Modifier"
                            >
                              <Edit2 size={18} />
                            </button>
                            <button
                              onClick={() => setHistoryAppointment(apt)}
                              className="p-2.5 bg-white border border-gray-200 text-gray-400 rounded-xl hover:text-blue-500 hover:shadow-sm transition-all"
                              title="Historique des rendez-vous"
                            >
                              <History size={18} />
                            </button>
                            <button
                              onClick={() => handleDelete(apt.id)}
                              className="p-2.5 bg-white border border-gray-200 text-gray-400 rounded-xl hover:text-red-500 hover:shadow-sm transition-all"
                              title="Supprimer"
                            >
                              <Trash2 size={18} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Card View */}
            <div className="2xl:hidden divide-y divide-gray-100">
              {paginatedAppointments.map((apt, index) => {
                const data = getDisplayData(apt);
                return (
                  <div
                    key={apt.id}
                    className={`p-5 hover:bg-gray-50 transition-colors space-y-4 opacity-0 animate-fade-in-up ${apt.status === 'pending' ? 'bg-yellow-50/20 border-l-4 border-l-yellow-500' : 'bg-white'}`}
                    style={{ animationDelay: `${index * 50}ms` }}
                  >
                    <div className="flex justify-between items-start">
                      <div className="flex items-center">
                        <div className="w-10 h-10 rounded-xl bg-gray-100 flex items-center justify-center border border-gray-200 text-gray-400 font-black text-xs uppercase tracking-widest">
                          {data.userName.charAt(0)}
                        </div>
                        <div className="ml-3">
                          <h4 className="font-black text-gray-900 leading-none mb-1">{data.userName}</h4>
                          {data.userEmail && data.userEmail.trim() !== '' && (
                            <div className="flex items-center gap-1.5 text-[11px] text-gray-400 font-semibold mb-0.5">
                              <Mail size={12} className="text-brand-teal shrink-0" /> {data.userEmail}
                            </div>
                          )}
                          {data.userPhone && (
                            <a 
                              href={`tel:${data.userPhone}`}
                              className="flex items-center gap-1.5 text-xs text-gray-500 font-semibold hover:text-brand-teal transition-colors tracking-wide"
                            >
                              <Phone size={12} className="text-brand-teal shrink-0" /> {data.userPhone}
                            </a>
                          )}
                        </div>
                      </div>
                      <div className={`px-2 py-1 rounded text-[8px] font-black uppercase tracking-widest ${
                        apt.status === 'accepted' ? 'bg-green-100 text-green-700' :
                        apt.status === 'rejected' ? 'bg-red-100 text-red-700' :
                        'bg-amber-100 text-amber-800'
                      }`}>
                        {apt.status === 'accepted' ? 'Confirmé' : apt.status === 'rejected' ? 'Annulé' : 'En attente'}
                      </div>
                    </div>

                    <div className="bg-gray-50/50 p-4 rounded-2xl border border-gray-100 space-y-3">
                      <div className="space-y-2">
                        {getDisplayProperties(apt).map((prop, idx) => {
                          const details = getPropertySubDetails(prop.property);
                          const location = details?.location;
                          const area = details?.area;
                          const priceVal = details?.priceVal;
                          const isLand = details?.isLand;

                          return (
                            <div key={prop.id + '-' + idx} className="flex items-start gap-2">
                              <div className="w-5 h-5 rounded-full bg-gray-100 flex items-center justify-center text-gray-400 flex-shrink-0 mt-0.5">
                                <Building2 size={11} className="text-gray-500" />
                              </div>
                              <div className="min-w-0 flex-1">
                                <span className="block text-xs font-bold text-gray-800 truncate" title={prop.title}>
                                  {prop.title}
                                </span>
                                {(location || area || priceVal) && (
                                  <span className="block text-[11px] text-gray-500 font-semibold truncate mt-0.5">
                                    {location && <span>{location}</span>}
                                    {location && area ? <span className="text-gray-400 font-normal"> • </span> : null}
                                    {area && <span>{area}</span>}
                                    {(location || area) && priceVal ? <span className="text-gray-400 font-normal"> • </span> : null}
                                    {priceVal ? (
                                      <Price 
                                        amount={priceVal} 
                                        priceType={isLand ? 'per_m2' : undefined} 
                                        fontSans={true}
                                        className="text-gray-500 font-semibold text-[11px]" 
                                      />
                                    ) : null}
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                      {data.userNotes && (
                        <div className="mt-2.5 text-[11px] text-gray-500 bg-white rounded-xl p-2.5 border border-gray-100/80 italic flex items-start gap-1.5 leading-relaxed shadow-sm">
                          <MessageSquare size={12} className="text-brand-teal/80 mt-0.5 flex-shrink-0" />
                          <span>"{data.userNotes}"</span>
                        </div>
                      )}
                      <div className="flex items-center justify-between border-t border-gray-100 pt-2 mt-2">
                        <div className="flex items-center text-[9px] font-black text-gray-500 uppercase tracking-widest">
                          <Calendar size={12} className="mr-1.5 text-brand-teal" />
                          {formatDate(apt.date)}
                        </div>
                        <div className="flex items-center text-[9px] font-black text-gray-500 uppercase tracking-widest">
                          <Clock size={12} className="mr-1.5" />
                          {apt.time}
                        </div>
                      </div>
                    </div>

                    <div className="flex gap-2 pt-2">
                      {apt.status === 'pending' && (
                        <>
                          <button
                            onClick={() => handleUpdateStatus(apt.id, 'accepted')}
                            className="flex-1 py-2.5 bg-green-600 text-white text-[10px] font-black uppercase tracking-widest rounded-xl hover:bg-green-700 transition flex items-center justify-center gap-2"
                          >
                            <Check size={14} /> Confirmer
                          </button>
                          <button
                            onClick={() => handleUpdateStatus(apt.id, 'rejected')}
                            className="flex-1 py-2.5 bg-red-500 text-white text-[10px] font-black uppercase tracking-widest rounded-xl hover:bg-red-600 transition flex items-center justify-center gap-2"
                          >
                            <X size={14} /> Refuser
                          </button>
                        </>
                      )}
                      <button
                        onClick={() => openEditAppointment(apt)}
                        className="p-2.5 bg-gray-100 text-gray-400 rounded-xl hover:bg-brand-teal hover:text-white transition active:scale-95"
                        title="Modifier"
                      >
                        <Edit2 size={16} />
                      </button>
                      <button
                        onClick={() => setHistoryAppointment(apt)}
                        className="p-2.5 bg-gray-100 text-gray-400 rounded-xl hover:bg-blue-500 hover:text-white transition active:scale-95"
                        title="Historique"
                      >
                        <History size={16} />
                      </button>
                      <button
                        onClick={() => handleDelete(apt.id)}
                        className="p-2.5 bg-gray-100 text-gray-400 rounded-xl hover:bg-red-500 hover:text-white transition active:scale-95"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Pagination Footer */}
            <div className="p-4 border-t border-gray-100 bg-white flex flex-col md:flex-row items-center justify-between gap-4">
              <div className="text-xs text-gray-500 font-medium">
                Affichage de <span className="font-bold text-gray-900">{(currentPage - 1) * itemsPerPage + 1}</span> à <span className="font-bold text-gray-900">{Math.min(currentPage * itemsPerPage, sortedAppointments.length)}</span> sur <span className="font-bold text-gray-900">{sortedAppointments.length}</span>
              </div>

              <div className="flex items-center gap-3">
                {sortedAppointments.length > itemsPerPage && (
                  <button
                    onClick={() => setShowAll(!showAll)}
                    className={`flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-xl border transition-all shadow-sm mr-2 ${
                      showAll 
                        ? 'bg-blue-600 border-blue-600 text-white shadow-blue-200' 
                        : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50'
                    }`}
                  >
                    <List size={14} />
                    {showAll ? 'Pagination' : 'Afficher tout'}
                  </button>
                )}

                {!showAll && totalPages > 1 && (
                  <Pagination
                    currentPage={currentPage}
                    totalPages={totalPages}
                    onPrev={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
                    onNext={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
                    onPageSelect={(page) => setCurrentPage(page)}
                  />
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </div>

      {/* Modals */}

      {editingAppointment && (
        <EditAppointmentModal
          editingAppointment={editingAppointment}
          onClose={() => {
            setEditingAppointment(null);
            setEditAdditionalProps([]);
            setEditErrors({});
          }}
          onSubmit={saveEditAppointment}
          user={effectiveUser}
          editForm={editForm}
          setEditForm={setEditForm}
          editErrors={editErrors}
          setEditErrors={setEditErrors}
          properties={properties}
          editAdditionalProps={editAdditionalProps}
          setEditAdditionalProps={setEditAdditionalProps}
        />
      )}

      {showCalendar && (
        <AppointmentsCalendarModal
          onClose={() => setShowCalendar(false)}
          appointments={appointments}
          properties={properties}
          users={users}
          onUpdateStatus={handleUpdateStatus}
          onDelete={handleDelete}
          onEdit={openEditAppointment}
        />
      )}

      {historyAppointment && (
        <ClientAppointmentsHistoryModal
          onClose={() => setHistoryAppointment(null)}
          clientAppointment={historyAppointment}
          appointments={appointments}
          properties={properties}
          users={users}
          onUpdateStatus={handleUpdateStatus}
          onDelete={handleDelete}
          onEdit={openEditAppointment}
        />
      )}
    </>
  );
};

export default AppointmentsManagement;
