import { Trash2, X, Calendar, Mail, Phone, Clock, Check, MessageSquare } from 'lucide-react';
import { Property } from '@/types';
import { usePropertiesManagement } from '../hooks/usePropertiesManagement';

type Mgmt = ReturnType<typeof usePropertiesManagement>;

type PropertyAppointmentHistoryModalProps = Pick<Mgmt, 'appointments' | 'historyStatusFilter' | 'setHistoryStatusFilter' | 'setHistoryProperty' | 'handleUpdateStatus' | 'handleDeleteAppointment' | 'formatDate'> & {
  historyProperty: Property;
};

/** Appointment history for one property, opened from its row in the admin list. */
const PropertyAppointmentHistoryModal = ({
  historyProperty,
  appointments,
  historyStatusFilter,
  setHistoryStatusFilter,
  setHistoryProperty,
  handleUpdateStatus,
  handleDeleteAppointment,
  formatDate,
}: PropertyAppointmentHistoryModalProps) => {
  const historyPropertyApts = appointments.filter(a => a.propertyId === historyProperty.id);
  const filteredHistoryApts = historyStatusFilter === 'all'
    ? historyPropertyApts
    : historyPropertyApts.filter(a => a.status === historyStatusFilter);

  const sortedHistoryApts = [...filteredHistoryApts].sort(
    (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
  );

  return (
    <div className="fixed inset-0 bg-black/60 z-[60] flex items-center justify-center p-4 backdrop-blur-sm animate-fade-in">
      <div className="bg-white rounded-3xl w-full max-w-2xl max-h-[85vh] overflow-hidden flex flex-col shadow-xl animate-scale-in">
        {/* Header */}
        <div className="p-6 border-b border-gray-100 flex items-center justify-between bg-gray-50/50">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-emerald-50 text-emerald-600 rounded-2xl">
              <Calendar size={22} />
            </div>
            <div>
              <h3 className="text-lg font-bold text-gray-900 leading-tight">Historique des Rendez-vous</h3>
              <p className="text-xs text-gray-500 mt-0.5 truncate max-w-[320px] md:max-w-[400px]" title={historyProperty.title}>
                {historyProperty.title}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="px-3 py-1 bg-emerald-100/70 border border-emerald-250 text-emerald-800 rounded-full text-[10px] font-black uppercase tracking-wider whitespace-nowrap shrink-0">
              {historyPropertyApts.length} au total
            </span>
            <button
              onClick={() => { setHistoryProperty(null); setHistoryStatusFilter('all'); }}
              className="p-1.5 hover:bg-gray-100 rounded-lg text-gray-400 hover:text-gray-600 transition"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Status Filters inside Modal */}
        <div className="px-6 py-3 border-b border-gray-150 flex flex-wrap items-center gap-1.5 bg-white">
          <span className="text-[10px] font-extrabold text-gray-400 uppercase tracking-widest mr-2">Filtrer:</span>
          <button
            onClick={() => setHistoryStatusFilter('all')}
            className={`px-3 py-1 text-[10px] font-extrabold rounded-lg border transition ${
              historyStatusFilter === 'all'
                ? 'bg-blue-600 border-blue-600 text-white shadow-sm'
                : 'bg-gray-50 border-gray-200 text-gray-600 hover:bg-gray-100'
            }`}
          >
            Tous ({historyPropertyApts.length})
          </button>
          <button
            onClick={() => setHistoryStatusFilter('pending')}
            className={`px-3 py-1 text-[10px] font-extrabold rounded-lg border transition ${
              historyStatusFilter === 'pending'
                ? 'bg-yellow-500 border-yellow-500 text-white shadow-sm'
                : 'bg-yellow-50/50 border-yellow-100 text-yellow-700 hover:bg-yellow-50'
            }`}
          >
            En attente ({historyPropertyApts.filter(a => a.status === 'pending').length})
          </button>
          <button
            onClick={() => setHistoryStatusFilter('accepted')}
            className={`px-3 py-1 text-[10px] font-extrabold rounded-lg border transition ${
              historyStatusFilter === 'accepted'
                ? 'bg-green-600 border-green-600 text-white shadow-sm'
                : 'bg-green-50 border-green-150 text-green-700 hover:bg-green-50'
            }`}
          >
            Confirmés ({historyPropertyApts.filter(a => a.status === 'accepted').length})
          </button>
          <button
            onClick={() => setHistoryStatusFilter('rejected')}
            className={`px-3 py-1 text-[10px] font-extrabold rounded-lg border transition ${
              historyStatusFilter === 'rejected'
                ? 'bg-red-500 border-red-500 text-white shadow-sm'
                : 'bg-red-50 border-red-150 text-red-700 hover:bg-red-50'
            }`}
          >
            Annulés ({historyPropertyApts.filter(a => a.status === 'rejected').length})
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-6 overflow-y-auto space-y-4 flex-1 bg-gray-50/30">
          {sortedHistoryApts.length === 0 ? (
            <div className="p-16 text-center text-gray-400 bg-white rounded-2xl border border-gray-100">
              <Calendar size={48} className="mx-auto mb-4 opacity-20 text-emerald-500" />
              <p className="font-extrabold text-sm">Aucun rendez-vous trouvé</p>
              <p className="text-xs text-gray-400 mt-1">Aucune demande correspondant à ces critères.</p>
            </div>
          ) : (
            sortedHistoryApts.map(apt => {
              const clientName = apt.clientName || apt.userName || 'Client inconnu';
              const email = apt.clientEmail || apt.userEmail || '';
              const phone = apt.clientPhone || apt.userPhone || '';
              
              // Parse custom notes safely
              const rawNotes = apt.notes || apt.message || '';
              const cleanNotes = rawNotes.match(/^\[PROPS:[^\]]*\](.*)/s)
                ? rawNotes.replace(/^\[PROPS:[^\]]*\]/s, '').trim()
                : rawNotes;

              return (
                <div
                  key={apt.id}
                  className={`p-5 rounded-2xl border bg-white shadow-sm transition-all flex flex-col gap-3 hover:shadow-md ${
                    apt.status === 'pending' ? 'border-yellow-200 bg-yellow-50/20' : 
                    apt.status === 'accepted' ? 'border-green-100' :
                    apt.status === 'rejected' ? 'border-red-100' :
                    'border-gray-100'
                  }`}
                >
                  {/* Row 1: Client info + Status badge */}
                  <div className="flex justify-between items-start gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-gray-100 border border-gray-200 text-gray-600 flex items-center justify-center font-black text-sm shrink-0">
                        {clientName.charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <h4 className="font-bold text-gray-900 text-sm leading-tight truncate">{clientName}</h4>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-1 text-[10px] text-gray-400 font-medium min-w-0">
                          {email && (
                            <span className="flex items-center gap-1 min-w-0 max-w-[160px] sm:max-w-none" title={email}>
                              <Mail size={10} className="text-emerald-500 shrink-0" />
                              <span className="truncate">{email}</span>
                            </span>
                          )}
                          {phone && (
                            <a href={`tel:${phone}`} className="flex items-center gap-1 shrink-0 hover:text-emerald-600 transition-colors">
                              <Phone size={10} className="text-emerald-500" /> {phone}
                            </a>
                          )}
                        </div>
                      </div>
                    </div>
                    
                    {/* Status Badge */}
                    <div className={`px-2.5 py-1 rounded-lg text-[9px] font-black uppercase tracking-wider whitespace-nowrap border shrink-0 ${
                      apt.status === 'accepted' ? 'bg-green-50 text-green-700 border-green-200' :
                      apt.status === 'rejected' ? 'bg-red-50 text-red-700 border-red-200' :
                      'bg-amber-50 text-amber-800 border-amber-200'
                    }`}>
                      {apt.status === 'accepted' ? 'Confirmé' : apt.status === 'rejected' ? 'Annulé' : 'En attente'}
                    </div>
                  </div>

                  {/* Row 2: Date, Time & Meeting Type */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-gray-100">
                    <div className="flex items-center gap-4">
                      <span className="flex items-center gap-1.5 text-xs font-bold text-gray-600">
                        <Calendar size={13} className="text-emerald-500" /> {formatDate(apt.date)}
                      </span>
                      <span className="flex items-center gap-1.5 text-xs font-semibold text-gray-400">
                        <Clock size={13} /> {apt.time}
                      </span>
                    </div>
                    <span className="text-[10px] font-bold text-gray-400 bg-gray-50 border border-gray-100 px-2 py-1 rounded-lg">
                      {apt.meetingType === 'visite' ? '🏠 Visite sur place' : apt.meetingType === 'appel' ? '📞 Appel téléphonique' : '🏢 Réunion en agence'}
                    </span>
                  </div>

                  {/* Row 3: Client notes */}
                  {cleanNotes && (
                    <div className="text-xs text-gray-600 bg-gray-50 rounded-xl p-3 border border-gray-100 italic flex items-start gap-2 leading-relaxed">
                      <MessageSquare size={13} className="text-emerald-500/80 mt-0.5 flex-shrink-0" />
                      <span>"{cleanNotes}"</span>
                    </div>
                  )}

                  {/* Row 4: Quick Actions */}
                  <div className="flex items-center justify-end gap-2">
                    {apt.status === 'pending' && (
                      <>
                        <button
                          onClick={() => handleUpdateStatus(apt.id, 'accepted')}
                          className="flex items-center gap-1.5 px-3 py-1.5 bg-green-600 text-white rounded-lg hover:bg-green-700 transition font-bold text-xs shadow-sm shadow-green-100 active:scale-95"
                        >
                          <Check size={13} /> Confirmer
                        </button>
                        <button
                          onClick={() => handleUpdateStatus(apt.id, 'rejected')}
                          className="flex items-center gap-1.5 px-3 py-1.5 bg-red-500 text-white rounded-lg hover:bg-red-600 transition font-bold text-xs shadow-sm shadow-red-100 active:scale-95"
                        >
                          <X size={13} /> Refuser
                        </button>
                      </>
                    )}
                    
                    <button
                      onClick={() => handleDeleteAppointment(apt.id)}
                      className="p-1.5 bg-white border border-gray-200 text-gray-400 rounded-lg hover:text-red-500 hover:border-red-200 hover:bg-red-50 transition shrink-0 ml-auto active:scale-95"
                      title="Supprimer définitivement"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-gray-100 flex justify-end bg-gray-50/30">
          <button
            onClick={() => { setHistoryProperty(null); setHistoryStatusFilter('all'); }}
            className="px-5 py-2.5 bg-gray-200 text-gray-700 hover:bg-gray-300 font-bold text-xs rounded-xl transition outline-none active:scale-[0.98]"
          >
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
};

export default PropertyAppointmentHistoryModal;
