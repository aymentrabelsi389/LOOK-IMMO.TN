import React from 'react';
import { Target, Search, Trash2, MapPin, Phone, User as UserIcon, X, ChevronLeft, ChevronRight, Sparkles, AlertCircle, CheckCircle2, Edit2 } from 'lucide-react';
import { ClientDemand, Property } from '@/types';
import { clientDemandsAPI } from '@/services/api';
import Price from '@/components/common/Price';
import PropertyMatchModal from '@/features/properties/admin/PropertyMatchModal';
import { useDemandsManagement } from '../hooks/useDemandsManagement';
import CustomDropdown from '@/components/ui/CustomDropdown';
import { StatusDropdown } from './StatusDropdown';
import { createPortal } from 'react-dom';

interface DemandsManagementProps {
  clientDemands?: ClientDemand[];
  setClientDemands?: React.Dispatch<React.SetStateAction<ClientDemand[]>>;
  properties?: Property[];
}

const DemandsManagement = ({
  clientDemands: initialDemands,
  setClientDemands: updateDemands,
  properties = []
}: DemandsManagementProps) => {
  const {
    demands,
    loading,
    filter,
    setFilter,
    contractFilter,
    setContractFilter,
    matchFilter,
    setMatchFilter,
    searchQuery,
    setSearchQuery,
    sortBy,
    setSortBy,
    selectedDemand,
    setSelectedDemand,
    editingDemand,
    setEditingDemand,
    isMatchModalOpen,
    setIsMatchModalOpen,
    currentPage,
    setCurrentPage,
    totalPages,
    showAll,
    setShowAll,
    sortedDemands,
    paginatedDemands,
    withMatchesCount,
    noMatchesCount,
    getMatchesForDemand,
    handleUpdateStatus,
    handleDelete,
    handleEditSubmit,
    handleIgnoreMatchInDemands
  } = useDemandsManagement({ initialDemands, updateDemands, properties });

  if (loading) return <div className="p-8 text-center text-sm font-bold text-gray-500 animate-pulse">Chargement des demandes...</div>;

  return (
    <>
      <div className="space-y-6 animate-fade-in-up">
        {/* Dashboard Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 rounded-xl bg-blue-50 flex items-center justify-center text-blue-500">
                <UserIcon size={20} />
              </div>
              <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Total Demandes</span>
            </div>
            <div className="text-2xl font-black text-gray-900 leading-none">{demands.length}</div>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 rounded-xl bg-green-50 flex items-center justify-center text-green-500">
                <Sparkles size={20} />
              </div>
              <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Avec Matchs</span>
            </div>
            <div className="text-2xl font-black text-green-600 leading-none">{withMatchesCount}</div>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 rounded-xl bg-red-50 flex items-center justify-center text-red-400">
                <AlertCircle size={20} />
              </div>
              <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Sans Matchs</span>
            </div>
            <div className="text-2xl font-black text-red-500 leading-none">{noMatchesCount}</div>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 rounded-xl bg-brand-teal/10 flex items-center justify-center text-brand-teal">
                <CheckCircle2 size={20} />
              </div>
              <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Opportunités</span>
            </div>
            <div className="text-2xl font-black text-brand-dark leading-none">
              {demands.filter(d => d.status === 'searching' && getMatchesForDemand(d).length > 0).length}
            </div>
          </div>
        </div>

        {/* Header Section */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-900 leading-tight uppercase tracking-tight">Opportunités Clients</h1>
            <p className="text-sm text-gray-500 mt-1">Gérez et connectez vos clients aux biens correspondants</p>
          </div>
        </div>

        {/* Search & Filter Bar */}
        <div className="flex flex-col lg:flex-row gap-3 relative z-30">
          <div className="relative flex-1">
            <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 text-gray-400" size={20} />
            <input
              type="text"
              placeholder="Rechercher par nom, téléphone ou description..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-12 pr-4 py-3.5 bg-white border border-gray-100 rounded-2xl shadow-sm focus:outline-none focus:border-brand-teal transition-all outline-none"
            />
          </div>
          <div className="flex flex-wrap xl:flex-nowrap gap-2 w-full lg:w-auto">
            {/* Contract Type Filter (Achat / Location / Tous) */}
            <CustomDropdown
              value={contractFilter}
              onChange={(val) => setContractFilter(val as 'all' | 'rent' | 'sale')}
              options={[
                { value: 'all', label: '🏷️ Tous (Achat/Loc.)' },
                { value: 'sale', label: '🔑 Achat' },
                { value: 'rent', label: '🏠 Location' }
              ]}
              triggerClassName="w-full sm:w-[170px] flex items-center justify-between gap-3 px-4 py-3.5 bg-white border border-gray-100 rounded-2xl shadow-sm hover:border-brand-teal/50 focus:outline-none focus:border-brand-teal focus:ring-4 focus:ring-brand-teal/10 transition-all text-[10px] font-black text-gray-600 uppercase tracking-widest cursor-pointer"
              menuClassName="absolute left-0 sm:right-0 z-[70] mt-2 w-full sm:w-[170px] bg-white border border-gray-100 rounded-2xl shadow-lg py-2 overflow-y-auto max-h-60 animate-fade-in-up"
              optionClassName="w-full flex items-center justify-between px-4 py-2.5 text-left text-[10px] font-black uppercase tracking-widest transition-colors"
            />
            {/* Status Filter */}
            <CustomDropdown
              value={filter}
              onChange={setFilter}
              options={[
                { value: 'all', label: 'Tous les statuts' },
                { value: 'searching', label: 'En recherche' },
                { value: 'contacted', label: 'Contacté' },
                { value: 'matched', label: 'Matché' },
                { value: 'closed', label: 'Fermé' }
              ]}
              triggerClassName="w-full sm:w-[160px] flex items-center justify-between gap-3 px-4 py-3.5 bg-white border border-gray-100 rounded-2xl shadow-sm hover:border-brand-teal/50 focus:outline-none focus:border-brand-teal focus:ring-4 focus:ring-brand-teal/10 transition-all text-[10px] font-black text-gray-600 uppercase tracking-widest cursor-pointer"
              menuClassName="absolute left-0 sm:right-0 z-[70] mt-2 w-full sm:w-[160px] bg-white border border-gray-100 rounded-2xl shadow-lg py-2 overflow-y-auto max-h-60 animate-fade-in-up"
              optionClassName="w-full flex items-center justify-between px-4 py-2.5 text-left text-[10px] font-black uppercase tracking-widest transition-colors"
            />
            {/* Matching Filter */}
            <CustomDropdown
              value={matchFilter}
              onChange={setMatchFilter}
              options={[
                { value: 'all', label: 'Tout matching' },
                { value: 'with-matches', label: 'Avec Matchs' },
                { value: 'no-matches', label: 'Sans Match' }
              ]}
              triggerClassName="w-full sm:w-[160px] flex items-center justify-between gap-3 px-4 py-3.5 bg-white border border-gray-100 rounded-2xl shadow-sm hover:border-brand-teal/50 focus:outline-none focus:border-brand-teal focus:ring-4 focus:ring-brand-teal/10 transition-all text-[10px] font-black text-gray-600 uppercase tracking-widest cursor-pointer"
              menuClassName="absolute left-0 sm:right-0 z-[70] mt-2 w-full sm:w-[160px] bg-white border border-gray-100 rounded-2xl shadow-lg py-2 overflow-y-auto max-h-60 animate-fade-in-up"
              optionClassName="w-full flex items-center justify-between px-4 py-2.5 text-left text-[10px] font-black uppercase tracking-widest transition-colors"
            />
            {/* Sort Dropdown */}
            <CustomDropdown
              value={sortBy}
              onChange={(val) => setSortBy(val as 'created-desc' | 'created-asc' | 'matches-desc')}
              options={[
                { value: 'created-desc', label: '📅 Récent' },
                { value: 'created-asc', label: '📅 Ancien' },
                { value: 'matches-desc', label: '✨ Opportunités' }
              ]}
              triggerClassName="w-full sm:w-[160px] flex items-center justify-between gap-3 px-4 py-3.5 bg-white border border-gray-100 rounded-2xl shadow-sm hover:border-brand-teal/50 focus:outline-none focus:border-brand-teal focus:ring-4 focus:ring-brand-teal/10 transition-all text-[10px] font-black text-gray-600 uppercase tracking-widest cursor-pointer"
              menuClassName="absolute left-0 sm:right-0 z-[70] mt-2 w-full sm:w-[160px] bg-white border border-gray-100 rounded-2xl shadow-lg py-2 overflow-y-auto max-h-60 animate-fade-in-up"
              optionClassName="w-full flex items-center justify-between px-4 py-2.5 text-left text-[10px] font-black uppercase tracking-widest transition-colors"
            />
          </div>
        </div>

        {/* Main Container */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          {sortedDemands.length === 0 ? (
            <div className="p-20 text-center">
              <div className="flex flex-col items-center justify-center max-w-sm mx-auto">
                <Target size={64} className="text-gray-100 mb-6" />
                <h3 className="text-lg font-black text-gray-900 mb-2">Aucune demande trouvée</h3>
                <p className="text-xs text-gray-400 font-medium">Modifiez vos filtres de recherche ou attendez que de nouveaux clients soumettent des besoins.</p>
              </div>
            </div>
          ) : (
            <>
              {/* Desktop Table View */}
              <div className="hidden 2xl:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-gray-50/50">
                    <tr className="border-b border-gray-100 text-[10px] font-black text-gray-400 uppercase tracking-widest">
                      <th className="px-8 py-5">Client</th>
                      <th className="px-6 py-5">Demande</th>
                      <th className="px-6 py-5">Budget & Lieu</th>
                      <th className="px-6 py-5">Statut</th>
                      <th className="px-6 py-5">Correspondances</th>
                      <th className="px-8 py-5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {paginatedDemands.map((demand, index) => {
                      const matches = getMatchesForDemand(demand);
                      return (
                        <tr
                          key={demand.id}
                          className={`group hover:bg-blue-50/30 transition-all duration-200 cursor-default opacity-0 animate-fade-in-up ${demand.status === 'searching' ? 'bg-orange-50/30' : ''}`}
                          style={{ animationDelay: `${index * 50}ms` }}
                        >
                          <td className="px-8 py-5">
                            <div className="flex items-center">
                              <div className="w-10 h-10 rounded-xl bg-gray-100 flex items-center justify-center border border-gray-200 text-gray-400 group-hover:bg-white group-hover:shadow-sm transition-all font-black text-xs">
                                {demand.clientName.charAt(0)}
                              </div>
                              <div className="ml-4">
                                <div className="font-black text-gray-900 group-hover:text-brand-dark transition-colors leading-none mb-1">{demand.clientName}</div>
                                {demand.phone && (
                                  <a 
                                    href={`tel:${demand.phone}`}
                                    className="text-xs text-gray-500 font-semibold flex items-center gap-1.5 hover:text-brand-teal transition-colors tracking-wide"
                                  >
                                    <Phone size={12} className="text-brand-teal shrink-0" /> {demand.phone}
                                  </a>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="px-6 py-5 max-w-xs">
                            <div className="text-xs font-bold text-gray-800 line-clamp-2 leading-relaxed mb-2">
                              "{demand.description}"
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="px-2.5 py-1 bg-gray-100 text-gray-600 rounded-lg text-[9px] font-black uppercase tracking-wider">
                                {demand.type}
                              </span>
                              {demand.contractType && (
                                <span className={`px-2.5 py-1 rounded-lg text-[9px] font-black uppercase tracking-wider ${
                                  demand.contractType === 'rent'
                                    ? 'bg-blue-50 text-blue-700 border border-blue-100'
                                    : 'bg-orange-50 text-orange-700 border border-orange-100'
                                }`}>
                                  {demand.contractType === 'rent' ? '🏠 Location' : '🔑 Achat'}
                                </span>
                              )}
                              {demand.priority === 'high' && (
                                <span className="px-2.5 py-1 bg-red-50 text-red-700 border border-red-100 rounded-lg text-[9px] font-black uppercase tracking-wider">
                                  🔥 Urgent
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-6 py-5">
                            <div className="font-black text-brand-dark text-base leading-tight mb-1">
                              {demand.budget ? <Price amount={demand.budget} fontSans={true} className="text-base font-black text-brand-dark" /> : 'Non spécifié'}
                            </div>
                            <div className="text-[10px] text-gray-400 font-bold uppercase tracking-wider flex items-center gap-1">
                              <MapPin size={10} className="text-brand-teal" /> {demand.location}
                            </div>
                          </td>
                          <td className="px-6 py-5">
                            <StatusDropdown
                              status={demand.status}
                              onChange={(newStatus) => handleUpdateStatus(demand.id, newStatus)}
                            />
                          </td>
                          <td className="px-6 py-5">
                            {matches.length > 0 ? (
                              <button
                                onClick={() => {
                                  setSelectedDemand(demand);
                                  setIsMatchModalOpen(true);
                                }}
                                className="group/btn inline-flex items-center gap-2 px-3 py-1.5 bg-gradient-to-r from-emerald-50 to-teal-50 hover:from-emerald-100 hover:to-teal-100 text-emerald-700 rounded-xl border border-emerald-200/60 shadow-sm transition-all text-xs font-black whitespace-nowrap flex-shrink-0"
                              >
                                <Sparkles size={14} className="text-emerald-500 animate-pulse flex-shrink-0" />
                                <span className="whitespace-nowrap">{matches.length} bien{matches.length > 1 ? 's' : ''} trouvé{matches.length > 1 ? 's' : ''}</span>
                                <span className="text-[10px] bg-white px-1.5 py-0.5 rounded-md text-emerald-800 font-bold border border-emerald-200 whitespace-nowrap flex-shrink-0">
                                  {matches[0].score}% max
                                </span>
                              </button>
                            ) : (
                              <span className="text-[10px] text-gray-400 font-bold italic uppercase tracking-wider">
                                Aucun match
                              </span>
                            )}
                          </td>
                          <td className="px-8 py-5 text-right">
                            <div className="flex items-center justify-end gap-1">
                              <button
                                onClick={() => setEditingDemand(demand)}
                                className="p-2 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-xl transition"
                                title="Modifier"
                              >
                                <Edit2 size={18} />
                              </button>
                              <button
                                onClick={() => handleDelete(demand.id)}
                                className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition"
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
                {paginatedDemands.map((demand, index) => {
                  const matches = getMatchesForDemand(demand);
                  return (
                    <div
                      key={demand.id}
                      className={`p-5 hover:bg-gray-50 transition-colors space-y-4 opacity-0 animate-fade-in-up ${demand.status === 'searching' ? 'bg-orange-50/20 border-l-4 border-l-orange-500' : 'bg-white'}`}
                      style={{ animationDelay: `${index * 50}ms` }}
                    >
                      <div className="flex justify-between items-start">
                        <div className="flex items-center">
                          <div className="w-10 h-10 rounded-xl bg-gray-100 flex items-center justify-center border border-gray-200 text-gray-400 font-black text-xs uppercase tracking-widest">
                            {demand.clientName.charAt(0)}
                          </div>
                          <div className="ml-3">
                            <h4 className="font-black text-gray-900 leading-none mb-1">{demand.clientName}</h4>
                            {demand.phone && (
                              <a 
                                href={`tel:${demand.phone}`}
                                className="flex items-center gap-1.5 text-xs text-gray-500 font-semibold hover:text-brand-teal transition-colors tracking-wide"
                              >
                                <Phone size={12} className="text-brand-teal shrink-0" /> {demand.phone}
                              </a>
                            )}
                          </div>
                        </div>
                        <div className="flex gap-2">
                          <button
                            onClick={() => setEditingDemand(demand)}
                            className="p-2 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-xl transition"
                            title="Modifier"
                          >
                            <Edit2 size={16} />
                          </button>
                          <button
                            onClick={() => handleDelete(demand.id)}
                            className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </div>

                      <div className="text-xs font-bold text-gray-700 bg-gray-50/80 p-3 rounded-xl border border-gray-100">
                        "{demand.description}"
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-[10px] uppercase font-black tracking-wider">
                        <div className="bg-gray-50 p-2.5 rounded-xl border border-gray-100 flex flex-col justify-center">
                          <span className="text-gray-400 block mb-0.5 text-[8px]">Type & Lieu</span>
                          <span className="text-gray-900 text-[11px] leading-tight font-black">
                            {demand.type}
                            {demand.contractType && ` (${demand.contractType === 'rent' ? 'Loc.' : 'Vente'})`}
                            {` • ${demand.location}`}
                          </span>
                        </div>
                        <div className="bg-gray-50 p-2.5 rounded-xl border border-gray-100 flex flex-col justify-center">
                          <span className="text-gray-400 block mb-0.5 text-[8px]">Budget</span>
                          <span className="text-brand-teal font-black text-sm sm:text-base leading-tight">
                            {demand.budget ? <Price amount={demand.budget} fontSans={true} className="text-sm sm:text-base text-brand-teal font-black" /> : 'Non spécifié'}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2 flex-nowrap">
                        <div className="flex-1 min-w-0">
                          <StatusDropdown
                            status={demand.status}
                            onChange={(newStatus) => handleUpdateStatus(demand.id, newStatus)}
                          />
                        </div>

                        {matches.length > 0 && (
                          <button
                            onClick={() => {
                              setSelectedDemand(demand);
                              setIsMatchModalOpen(true);
                            }}
                            className="flex-shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 px-3 py-1.5 bg-gradient-to-r from-emerald-50 to-teal-50 text-emerald-700 rounded-xl border border-emerald-200 text-xs font-black shadow-sm hover:shadow transition active:scale-95"
                          >
                            <Sparkles size={14} className="text-emerald-500 flex-shrink-0" />
                            <span className="whitespace-nowrap">{matches.length} match{matches.length > 1 ? 's' : ''} ({matches[0].score}%)</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Pagination Controls */}
              {sortedDemands.length > 0 && (
                <div className="p-4 border-t border-gray-100 bg-gray-50/50 flex flex-col sm:flex-row justify-between items-center gap-4">
                  <div className="flex items-center gap-3">
                    <span className="text-xs text-gray-500 font-medium">
                      Affichage de {showAll ? sortedDemands.length : Math.min((currentPage - 1) * 10 + 1, sortedDemands.length)} à {showAll ? sortedDemands.length : Math.min(currentPage * 10, sortedDemands.length)} sur {sortedDemands.length} demandes
                    </span>
                    <button
                      onClick={() => setShowAll(!showAll)}
                      className="text-xs font-bold text-brand-teal hover:underline"
                    >
                      {showAll ? 'Voir par page' : 'Tout afficher'}
                    </button>
                  </div>

                  {!showAll && totalPages > 1 && (
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                        disabled={currentPage === 1}
                        className="p-2 border border-gray-200 rounded-xl hover:bg-white disabled:opacity-30 disabled:hover:bg-transparent transition text-gray-600"
                      >
                        <ChevronLeft size={16} />
                      </button>
                      
                      {Array.from({ length: totalPages }, (_, i) => i + 1).map(page => (
                        <button
                          key={page}
                          onClick={() => setCurrentPage(page)}
                          className={`w-8 h-8 rounded-xl text-xs font-bold transition ${
                            currentPage === page
                              ? 'bg-brand-teal-dark text-white shadow-sm'
                              : 'text-gray-600 hover:bg-white border border-transparent hover:border-gray-200'
                          }`}
                        >
                          {page}
                        </button>
                      ))}

                      <button
                        onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                        disabled={currentPage === totalPages}
                        className="p-2 border border-gray-200 rounded-xl hover:bg-white disabled:opacity-30 disabled:hover:bg-transparent transition text-gray-600"
                      >
                        <ChevronRight size={16} />
                      </button>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {isMatchModalOpen && selectedDemand && (
        <PropertyMatchModal
          isOpen={isMatchModalOpen}
          onClose={() => {
            setIsMatchModalOpen(false);
            setSelectedDemand(null);
          }}
          demand={selectedDemand}
          matches={getMatchesForDemand(selectedDemand)}
          onIgnoreMatch={async (propertyId: string) => {
            if (!selectedDemand) return;
            const demandId = selectedDemand.id;

            // 1. Persist in localStorage as a fallback
            const localIgnored = JSON.parse(localStorage.getItem(`ignored_matches_${demandId}`) || '[]');
            if (!localIgnored.includes(propertyId)) {
              localIgnored.push(propertyId);
              localStorage.setItem(`ignored_matches_${demandId}`, JSON.stringify(localIgnored));
            }

            // 2. Build the full updated ignored list from the CURRENT selectedDemand
            const currentIgnored = selectedDemand.ignoredPropertyIds || [];
            const updatedIgnoredList = Array.from(new Set([...currentIgnored, propertyId]));

            // 3. Update selectedDemand so the modal hides the card immediately
            setSelectedDemand(prev => {
              if (!prev) return null;
              return { ...prev, ignoredPropertyIds: updatedIgnoredList };
            });

            // 4. Also update the main demands list so demandsMatches memo recalculates
            //    (without this the match reappears after the modal reopens)
            handleIgnoreMatchInDemands(demandId, updatedIgnoredList);

            // 5. Persist to the server
            try {
              await clientDemandsAPI.update(demandId, { ignoredPropertyIds: updatedIgnoredList });
            } catch (err) {
              console.log("Server does not support ignoredPropertyIds yet, using localStorage fallback.", err);
            }
          }}
        />
      )}

      {editingDemand && createPortal(
        <div className="fixed inset-0 bg-black/60 z-[100] flex items-center justify-center p-4 backdrop-blur-sm animate-fade-in" onClick={() => setEditingDemand(null)}>
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden flex flex-col animate-scale-in" onClick={(e) => e.stopPropagation()}>
            <div className="px-6 py-5 border-b border-gray-100 flex justify-between items-center bg-gray-50/50">
              <h3 className="text-lg font-black text-gray-900 flex items-center gap-2">
                <Target className="text-blue-600" size={20} />
                Modifier la Demande de {editingDemand.clientName}
              </h3>
              <button
                onClick={() => setEditingDemand(null)}
                className="p-2 hover:bg-gray-100 rounded-full transition text-gray-400 hover:text-gray-600"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} className="p-6 space-y-4 overflow-y-auto max-h-[80vh]">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">Nom Client *</label>
                  <input
                    required
                    type="text"
                    autoCapitalize="words"
                    autoComplete="name"
                    value={editingDemand.clientName}
                    onChange={e => {
                      const formatted = e.target.value.replace(/(?:^|\s)\S/g, (match) => match.toUpperCase());
                      setEditingDemand({ ...editingDemand, clientName: formatted });
                    }}
                    className="w-full px-4 py-3 border border-gray-200 rounded-2xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-sm font-medium transition-all"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">Téléphone</label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    autoComplete="tel"
                    value={editingDemand.phone || ''}
                    onChange={e => {
                      const onlyNumbers = e.target.value.replace(/\D/g, '');
                      setEditingDemand({ ...editingDemand, phone: onlyNumbers });
                    }}
                    onKeyDown={e => {
                      if (
                        ['Backspace', 'Delete', 'Tab', 'Escape', 'Enter', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key) ||
                        (e.ctrlKey || e.metaKey)
                      ) {
                        return;
                      }
                      if (!/^\d$/.test(e.key)) {
                        e.preventDefault();
                      }
                    }}
                    placeholder="Téléphone (chiffres uniquement)"
                    maxLength={15}
                    className="w-full px-4 py-3 border border-gray-200 rounded-2xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-sm font-medium transition-all"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">Description / Recherche *</label>
                <textarea
                  required
                  value={editingDemand.description}
                  onChange={e => setEditingDemand({ ...editingDemand, description: e.target.value })}
                  rows={3}
                  className="w-full px-4 py-3 border border-gray-200 rounded-2xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-sm font-medium transition-all"
                  placeholder="Ex: Cherche villa avec piscine..."
                ></textarea>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">Localisation *</label>
                  <input
                    required
                    type="text"
                    value={editingDemand.location}
                    onChange={e => setEditingDemand({ ...editingDemand, location: e.target.value })}
                    className="w-full px-4 py-3 border border-gray-200 rounded-2xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-sm font-medium transition-all"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">Budget Max (DT)</label>
                  <input
                    type="text"
                    value={editingDemand.budget ? editingDemand.budget.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ') : ''}
                    onChange={e => {
                      const raw = e.target.value.replace(/\s/g, '');
                      if (/^\d*$/.test(raw)) {
                        setEditingDemand({ ...editingDemand, budget: raw ? parseFloat(raw) : 0 });
                      }
                    }}
                    placeholder="Ex: 500 000"
                    className="w-full px-4 py-3 border border-gray-200 rounded-2xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-sm font-medium transition-all"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-2">Type de transaction *</label>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { value: 'sale', label: '🔑 Achat', active: 'bg-blue-50 border-blue-400 text-blue-700 shadow-sm shadow-blue-100', inactive: 'bg-gray-50 border-gray-100 text-gray-500 hover:border-blue-200 hover:bg-blue-50/50' },
                      { value: 'rent', label: '🏠 Location', active: 'bg-blue-50 border-blue-400 text-blue-700 shadow-sm shadow-blue-100', inactive: 'bg-gray-50 border-gray-100 text-gray-500 hover:border-blue-200 hover:bg-blue-50/50' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setEditingDemand({ ...editingDemand, contractType: opt.value })}
                      className={`py-2.5 rounded-2xl border-2 text-xs font-bold transition-all duration-200 text-center ${
                        editingDemand.contractType === opt.value ? opt.active : opt.inactive
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-2">Type de bien *</label>
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                  {(
                    [
                      { value: 'appartement', label: 'Appartement', emoji: '🏢' },
                      { value: 'villa', label: 'Villa', emoji: '🏡' },
                      { value: 'terrain', label: 'Terrain', emoji: '🌿' },
                      { value: 'bureau', label: 'Bureau', emoji: '💼' },
                      { value: 'commerce', label: 'Commerce', emoji: '🏪' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setEditingDemand({ ...editingDemand, type: opt.value })}
                      className={`flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-2xl border-2 text-xs font-bold transition-all duration-200 ${
                        editingDemand.type === opt.value
                          ? 'bg-blue-50 border-blue-400 text-blue-700 shadow-sm shadow-blue-100'
                          : 'bg-gray-50 border-gray-100 text-gray-500 hover:border-gray-300 hover:bg-white'
                      }`}
                    >
                      <span className="text-lg leading-none">{opt.emoji}</span>
                      <span className="leading-none mt-0.5">{opt.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-2">Priorité</label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { value: 'high', label: '🔴 Haute', active: 'bg-red-50 border-red-400 text-red-700 shadow-sm', inactive: 'bg-gray-50 border-gray-100 text-gray-500 hover:border-red-200 hover:bg-red-50/50' },
                      { value: 'medium', label: '🟡 Moyenne', active: 'bg-amber-50 border-amber-400 text-amber-700 shadow-sm', inactive: 'bg-gray-50 border-gray-100 text-gray-500 hover:border-amber-200 hover:bg-amber-50/50' },
                      { value: 'low', label: '🟢 Basse', active: 'bg-green-50 border-green-400 text-green-700 shadow-sm', inactive: 'bg-gray-50 border-gray-100 text-gray-500 hover:border-green-200 hover:bg-green-50/50' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setEditingDemand({ ...editingDemand, priority: opt.value })}
                      className={`py-2.5 rounded-2xl border-2 text-xs font-bold transition-all duration-200 text-center ${
                        editingDemand.priority === opt.value ? opt.active : opt.inactive
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">Statut</label>
                <select
                  value={editingDemand.status}
                  onChange={(e) => setEditingDemand({ ...editingDemand, status: e.target.value as ClientDemand['status'] })}
                  className="w-full px-4 py-3 border border-gray-200 rounded-2xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-sm font-medium transition-all"
                >
                  <option value="searching">Recherche active</option>
                  <option value="contacted">Contacté</option>
                  <option value="matched">Matché (Terminé)</option>
                  <option value="closed">Fermé</option>
                </select>
              </div>

              <div className="pt-4 flex justify-end gap-3 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setEditingDemand(null)}
                  className="px-5 py-2.5 bg-gray-100 text-gray-700 text-sm font-bold rounded-2xl hover:bg-gray-200 transition"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold rounded-2xl transition shadow-md active:scale-95"
                >
                  Enregistrer
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}
    </>
  );
};

export default DemandsManagement;
