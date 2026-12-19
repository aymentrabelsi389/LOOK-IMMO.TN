import React, { useState, useMemo, memo } from 'react';
import {
  GripVertical, MapPin, Star, Edit, Trash2, ChevronRight, ChevronDown, ChevronUp, ChevronsUp, FileText, Shield, Eye, Download, Calendar
} from 'lucide-react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Property, Appointment } from '@/types';
import { BACKEND_URL } from '@/services/api';
import { useData } from '@/context/DataContext';
import Price from '@/components/common/Price';
import { getImageSrc } from '@/utils/imageUtils';
const getDownloadUrl = (url: string) => {
  if (!url) return '';
  const cleanUrl = url.replace(BACKEND_URL, '');
  return `${BACKEND_URL}/api/download?url=${encodeURIComponent(cleanUrl)}`;
};

interface SortablePropertyItemProps {
  p: Property;
  openEditModal: (p: Property) => Promise<void>;
  handleDelete: (id: string) => void;
  handleQuickStatusChange: (id: string, status: 'available' | 'sold' | 'rented') => void;
  openHistoryModal: React.Dispatch<React.SetStateAction<Property | null>>;
  index: number;
  globalPosition: number;
  totalProperties: number;
  onMoveToTop: (id: string) => void;
  onMoveToBottom: (id: string) => void;
  onMoveUp: (id: string) => void;
  onMoveDown: (id: string) => void;
  onSetPosition: (id: string, pos: number) => void;
  isReordering: boolean;
  reorderingId: string | null;
}

const SortablePropertyItem = memo(({
  p,
  openEditModal,
  handleDelete,
  handleQuickStatusChange,
  openHistoryModal,
  globalPosition,
  totalProperties,
  onMoveToTop,
  onMoveToBottom,
  onMoveUp,
  onMoveDown,
  onSetPosition,
  isReordering,
  reorderingId
}: SortablePropertyItemProps) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: p.id });
  const [activePlanMenu, setActivePlanMenu] = useState(false);
  const [activePaperMenu, setActivePaperMenu] = useState(false);
  const { appointments } = useData();

  const isThisItemReordering = reorderingId === p.id;

  const propertyAppointments = useMemo(() => {
    return appointments?.filter((a: Appointment) => a.propertyId === p.id) || [];
  }, [appointments, p.id]);
  const appointmentsCount = propertyAppointments.length;

  const style: React.CSSProperties = {
    transform: CSS.Translate.toString(transform),
    transition: transition || undefined,
    zIndex: isDragging ? 50 : (activePlanMenu || activePaperMenu) ? 30 : 1,
    opacity: isDragging ? 0.3 : isThisItemReordering ? 0.6 : 1,
  };

  return (
    <div 
      ref={setNodeRef} 
      style={style} 
      className={`group bg-white border-b border-gray-100 last:border-0 hover:bg-blue-50/20 p-4 md:p-0 md:flex md:items-center md:min-w-[1100px] w-full overflow-hidden ${isDragging ? 'shadow-xl ring-2 ring-brand-teal/40 rounded-xl bg-teal-50/30' : ''}`}
    >
      {/* Mobile Card Layout */}
      <div className="flex flex-col w-full md:hidden gap-3">
        {/* Mobile Priority and Controls Strip */}
        <div className="flex items-center justify-between gap-2 bg-gray-50/90 p-2 rounded-xl border border-gray-200/70">
          <div className="flex items-center gap-1.5">
            <span
              className={`font-black text-xs px-2 py-0.5 rounded-lg shrink-0 ${
                globalPosition === 1
                  ? 'bg-amber-400 text-amber-950 ring-1 ring-amber-300 font-extrabold shadow-sm'
                  : globalPosition <= 3
                  ? 'bg-brand-teal text-white font-bold'
                  : 'bg-white text-gray-700 border border-gray-200 font-semibold'
              }`}
            >
              #{globalPosition}
            </span>
            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Priorité</span>
          </div>

          <div className="flex items-center gap-1">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const input = (e.currentTarget.elements.namedItem('pos') as HTMLInputElement);
                const val = parseInt(input.value);
                if (!isNaN(val) && val >= 1 && val <= totalProperties && val !== globalPosition) {
                  onSetPosition(p.id, val);
                }
              }}
              className="flex items-center"
            >
              <input
                name="pos"
                type="number"
                min={1}
                max={totalProperties}
                defaultValue={globalPosition}
                key={globalPosition}
                disabled={isReordering}
                onBlur={(e) => {
                  const val = parseInt(e.target.value);
                  if (!isNaN(val) && val >= 1 && val <= totalProperties && val !== globalPosition) {
                    onSetPosition(p.id, val);
                  } else {
                    e.target.value = String(globalPosition);
                  }
                }}
                className="w-10 h-6 text-center text-xs font-bold bg-white border border-gray-200 rounded-lg focus:outline-none focus:border-brand-teal disabled:opacity-50"
                title="Position"
              />
            </form>

            <button
              type="button"
              onClick={() => onMoveToTop(p.id)}
              disabled={globalPosition === 1 || isReordering}
              className="p-1 px-1.5 rounded-lg text-[10px] font-bold bg-white border border-gray-200 text-gray-600 hover:text-amber-600 hover:bg-amber-50 disabled:opacity-25"
              title="Placer en 1ère position (Top)"
            >
              🔝 1er
            </button>
            <button
              type="button"
              onClick={() => onMoveUp(p.id)}
              disabled={globalPosition === 1 || isReordering}
              className="p-1 rounded-lg bg-white border border-gray-200 text-gray-600 hover:text-brand-teal hover:bg-teal-50 disabled:opacity-25"
              title="Monter d'un rang"
            >
              <ChevronUp size={14} />
            </button>
            <button
              type="button"
              onClick={() => onMoveDown(p.id)}
              disabled={globalPosition === totalProperties || isReordering}
              className="p-1 rounded-lg bg-white border border-gray-200 text-gray-600 hover:text-brand-teal hover:bg-teal-50 disabled:opacity-25"
              title="Descendre d'un rang"
            >
              <ChevronDown size={14} />
            </button>
          </div>
        </div>

        {/* Top Info Row: Handle, Image, Details, Price */}
        <div className="flex items-start gap-3">
          {/* Reorder Handle */}
          <button {...attributes} {...listeners} className="p-1.5 text-gray-400 hover:text-gray-600 cursor-grab active:cursor-grabbing focus:outline-none shrink-0 self-center touch-none">
            <GripVertical size={16} />
          </button>
          
          {/* Property Image */}
          <div className="w-16 h-16 rounded-xl overflow-hidden border border-gray-200 shrink-0 relative shadow-sm">
            <img src={getImageSrc(p.images?.[0], 'thumb')} className="w-full h-full object-cover" alt="" loading="lazy" />
          </div>
          
          {/* Details (Title, Location, Price) */}
          <div className="flex-1 min-w-0">
            <h4 className="font-extrabold text-gray-900 leading-tight truncate text-sm">{p.title}</h4>
            <div className="flex items-center text-[10px] text-gray-400 mt-0.5">
              <MapPin size={10} className="mr-1 shrink-0" />
              <span className="truncate">{p.location?.city || (p as unknown as { city?: string }).city || 'N/A'}</span>
            </div>
            {p.ownerPhone && (
              <a href={`tel:${p.ownerPhone}`} className="flex items-center gap-1 text-[10px] text-blue-600 font-bold mt-0.5 hover:underline truncate max-w-[130px]">
                <span>📞</span>
                <span className="truncate">{p.ownerPhone}</span>
              </a>
            )}
            
            {/* Price badge right below details */}
            <div className="mt-1">
              <span className="font-extrabold text-blue-600 text-xs">
                <Price amount={p.price} priceType={p.priceType} />
                {p.listingType === 'rent' && <span className="text-[9px] text-gray-400 ml-0.5">/ Mois</span>}
              </span>
            </div>
          </div>
        </div>

        {/* Metadata Badge Bar */}
        <div className="flex flex-wrap items-center gap-1.5 bg-gray-50/60 p-2 rounded-xl border border-gray-100/50">
          {/* Status Badge - only show when not available */}
          {p.status === 'sold' && <span className="px-2 py-0.5 rounded-md text-[9px] font-extrabold bg-red-100 text-red-800 uppercase tracking-wider">Vendu</span>}
          {p.status === 'rented' && <span className="px-2 py-0.5 rounded-md text-[9px] font-extrabold bg-orange-100 text-orange-800 uppercase tracking-wider">Loué</span>}

          {/* Listing Type Badge */}
          <span className={`px-2 py-0.5 rounded-md text-[9px] font-extrabold uppercase tracking-wider ${p.listingType === 'sale' ? 'bg-blue-100 text-blue-800' : 'bg-teal-100 text-teal-800'}`}>
            {p.listingType === 'sale' ? 'Vente' : 'Location'}
          </span>

          {/* Rating Badge */}
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[9px] font-extrabold bg-yellow-50 text-yellow-750 border border-yellow-100 shadow-sm">
            <Star size={9} fill="currentColor" className="text-yellow-500" />
            {p.averageRating || 0}
          </span>

          {/* Document Plan Badge */}
          {p.features?.propertyPlan && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setActivePlanMenu(!activePlanMenu)}
                className="inline-flex items-center gap-1 px-2 py-0.5 bg-sky-50 border border-sky-100 text-sky-700 rounded-md text-[9px] font-extrabold outline-none hover:bg-sky-100 transition-colors"
              >
                <FileText size={8} /> Plan
              </button>
              {activePlanMenu && (
                <>
                  <div className="fixed inset-0 z-40 bg-transparent" onClick={() => setActivePlanMenu(false)} />
                  <div className="absolute bottom-full left-0 mb-1.5 z-50 bg-white border border-gray-150 rounded-xl shadow-xl p-1 min-w-[140px] text-[10px] font-bold text-gray-700">
                    <a
                      href={p.features.propertyPlan}
                      target="_blank"
                      rel="noreferrer"
                      onClick={() => setActivePlanMenu(false)}
                      className="flex items-center gap-2 px-3 py-1.5 hover:bg-blue-50 hover:text-blue-600 rounded-lg transition-colors"
                    >
                      <Eye size={12} /> Voir le PDF
                    </a>
                    <a
                      href={getDownloadUrl(p.features.propertyPlan)}
                      onClick={() => setActivePlanMenu(false)}
                      className="flex items-center gap-2 px-3 py-1.5 hover:bg-blue-50 hover:text-blue-600 rounded-lg transition-colors border-t border-gray-50"
                    >
                      <Download size={12} /> Télécharger
                    </a>
                  </div>
                </>
              )}
            </div>
          )}

          {/* Document Titre Bleu Badge */}
          {p.features?.ownerPaper && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setActivePaperMenu(!activePaperMenu)}
                className="inline-flex items-center gap-1 px-2 py-0.5 bg-purple-50 border border-purple-100 text-purple-700 rounded-md text-[9px] font-extrabold outline-none hover:bg-purple-100 transition-colors"
              >
                <Shield size={8} /> Titre bleu
              </button>
              {activePaperMenu && (
                <>
                  <div className="fixed inset-0 z-40 bg-transparent" onClick={() => setActivePaperMenu(false)} />
                  <div className="absolute bottom-full left-0 mb-1.5 z-50 bg-white border border-gray-150 rounded-xl shadow-xl p-1 min-w-[140px] text-[10px] font-bold text-gray-700">
                    <a
                      href={p.features.ownerPaper}
                      target="_blank"
                      rel="noreferrer"
                      onClick={() => setActivePaperMenu(false)}
                      className="flex items-center gap-2 px-3 py-1.5 hover:bg-purple-50 hover:text-purple-600 rounded-lg transition-colors"
                    >
                      <Eye size={12} /> Voir le PDF
                    </a>
                    <a
                      href={getDownloadUrl(p.features.ownerPaper)}
                      onClick={() => setActivePaperMenu(false)}
                      className="flex items-center gap-2 px-3 py-1.5 hover:bg-purple-50 hover:text-purple-600 rounded-lg transition-colors border-t border-gray-50"
                    >
                      <Download size={12} /> Télécharger
                    </a>
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        {/* Rendez-vous Row */}
        {appointmentsCount > 0 ? (
          <button
            type="button"
            onClick={() => openHistoryModal(p)}
            className="group/btn w-full flex items-center justify-between px-3 py-2.5 bg-emerald-50 hover:bg-emerald-600 border border-emerald-100 hover:border-emerald-600 rounded-xl transition-all active:scale-[0.98] outline-none"
          >
            <div className="flex items-center gap-2">
              <Calendar size={13} className="text-emerald-500 group-hover/btn:text-white transition-colors" />
              <span className="text-xs font-extrabold text-emerald-700 group-hover/btn:text-white transition-colors">
                {appointmentsCount} Rendez-vous
              </span>
            </div>
            <div className="flex items-center gap-2">
              {propertyAppointments.filter((a: Appointment) => a.status === 'pending').length > 0 && (
                <span className="flex items-center gap-1 text-[9px] font-bold text-yellow-600 group-hover/btn:text-yellow-200">
                  <span className="w-1.5 h-1.5 rounded-full bg-yellow-400"></span>
                  {propertyAppointments.filter((a: Appointment) => a.status === 'pending').length} en attente
                </span>
              )}
              {propertyAppointments.filter((a: Appointment) => a.status === 'accepted').length > 0 && (
                <span className="flex items-center gap-1 text-[9px] font-bold text-green-600 group-hover/btn:text-green-200">
                  <span className="w-1.5 h-1.5 rounded-full bg-green-500"></span>
                  {propertyAppointments.filter((a: Appointment) => a.status === 'accepted').length} confirmés
                </span>
              )}
              <ChevronRight size={13} className="text-emerald-400 group-hover/btn:text-white transition-colors" />
            </div>
          </button>
        ) : (
          <div className="w-full flex items-center gap-2 px-3 py-2 bg-gray-50 border border-gray-100 rounded-xl">
            <Calendar size={12} className="text-gray-300" />
            <span className="text-[10px] font-bold text-gray-400">Aucun rendez-vous</span>
          </div>
        )}

        {/* Action Button Row */}
        <div className="flex items-center gap-2 mt-1">
          {/* Quick Status Toggle */}
          <button
            type="button"
            onClick={() => handleQuickStatusChange(
              p.id,
              p.status === 'available'
                ? (p.listingType === 'rent' ? 'rented' : 'sold')
                : 'available'
            )}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border font-bold text-[10px] transition-all active:scale-[0.98] ${
              p.status === 'available'
                ? p.listingType === 'rent'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-orange-50 hover:border-orange-200 hover:text-orange-600'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-red-50 hover:border-red-200 hover:text-red-600'
                : p.status === 'rented'
                  ? 'bg-orange-50 border-orange-200 text-orange-700 hover:bg-emerald-50 hover:border-emerald-200 hover:text-emerald-700'
                  : 'bg-red-50 border-red-200 text-red-700 hover:bg-emerald-50 hover:border-emerald-200 hover:text-emerald-700'
            }`}
            title={
              p.status === 'available'
                ? p.listingType === 'rent' ? 'Marquer comme loué' : 'Marquer comme vendu'
                : 'Marquer comme disponible'
            }
          >
            <span>{p.status === 'available' ? '✅' : p.status === 'rented' ? '🟠' : '🔴'}</span>
            <span>{p.status === 'available' ? 'Dispo' : p.status === 'rented' ? 'Loué' : 'Vendu'}</span>
          </button>
          <button 
            onClick={() => openEditModal(p)} 
            className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-xl hover:bg-blue-700 transition-all font-bold text-xs shadow-md shadow-blue-200 active:scale-[0.98]"
          >
            <Edit size={14} /> Modifier
          </button>
          <button 
            onClick={() => handleDelete(p.id)} 
            className="w-9 h-9 shrink-0 flex items-center justify-center bg-red-50 border border-red-100 text-red-500 rounded-xl hover:bg-red-500 hover:text-white transition-all font-bold active:scale-[0.98]"
          >
            <Trash2 size={14} />
          </button>
        </div>
      </div>

      {/* Desktop Priority Column */}
      <div className="hidden md:flex md:w-48 md:px-4 md:py-4 md:items-center shrink-0">
        <div className="flex items-center gap-1.5 bg-gray-50 border border-gray-200/80 rounded-xl px-2 py-1.5 shadow-sm w-full">
          {/* Current position badge */}
          <span
            className={`font-black text-xs px-2 py-0.5 rounded-lg flex items-center justify-center shrink-0 ${
              globalPosition === 1
                ? 'bg-amber-400 text-amber-950 font-extrabold shadow-sm ring-1 ring-amber-300'
                : globalPosition <= 3
                ? 'bg-brand-teal text-white font-bold'
                : 'bg-white text-gray-700 border border-gray-200 font-semibold'
            }`}
            title={`Priorité globale #${globalPosition} sur ${totalProperties}`}
          >
            #{globalPosition}
          </span>

          {/* Direct numeric position input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const input = (e.currentTarget.elements.namedItem('pos') as HTMLInputElement);
              const val = parseInt(input.value);
              if (!isNaN(val) && val >= 1 && val <= totalProperties && val !== globalPosition) {
                onSetPosition(p.id, val);
              }
            }}
            className="flex items-center"
          >
            <input
              name="pos"
              type="number"
              min={1}
              max={totalProperties}
              defaultValue={globalPosition}
              key={globalPosition}
              disabled={isReordering}
              onBlur={(e) => {
                const val = parseInt(e.target.value);
                if (!isNaN(val) && val >= 1 && val <= totalProperties && val !== globalPosition) {
                  onSetPosition(p.id, val);
                } else {
                  e.target.value = String(globalPosition);
                }
              }}
              className="w-10 h-6 text-center text-xs font-bold bg-white border border-gray-200 rounded-lg focus:outline-none focus:border-brand-teal focus:ring-1 focus:ring-brand-teal disabled:opacity-50"
              title="Entrez un numéro de position (1 = premier) et appuyez sur Entrée"
            />
          </form>

          {/* Quick Action Buttons */}
          <div className="flex items-center gap-0.5 ml-auto">
            {/* Move to Top */}
            <button
              type="button"
              onClick={() => onMoveToTop(p.id)}
              disabled={globalPosition === 1 || isReordering}
              className="p-1 rounded-md text-gray-400 hover:text-amber-600 hover:bg-amber-50 disabled:opacity-20 disabled:pointer-events-none transition-colors"
              title="Placer en 1ère position (Top)"
            >
              <ChevronsUp size={14} />
            </button>

            {/* Move Up */}
            <button
              type="button"
              onClick={() => onMoveUp(p.id)}
              disabled={globalPosition === 1 || isReordering}
              className="p-1 rounded-md text-gray-400 hover:text-brand-teal hover:bg-teal-50 disabled:opacity-20 disabled:pointer-events-none transition-colors"
              title="Monter d'un rang"
            >
              <ChevronUp size={14} />
            </button>

            {/* Move Down */}
            <button
              type="button"
              onClick={() => onMoveDown(p.id)}
              disabled={globalPosition === totalProperties || isReordering}
              className="p-1 rounded-md text-gray-400 hover:text-brand-teal hover:bg-teal-50 disabled:opacity-20 disabled:pointer-events-none transition-colors"
              title="Descendre d'un rang"
            >
              <ChevronDown size={14} />
            </button>
          </div>
        </div>
      </div>

      {/* Desktop Handle & Image Row */}
      <div className="hidden md:flex md:items-center md:flex-1 md:px-6 md:py-4 min-w-0 overflow-hidden">
        <div className="flex items-center flex-1 min-w-0 overflow-hidden">
          <button {...attributes} {...listeners} className="p-2 mr-1 text-gray-400 hover:text-gray-600 cursor-grab active:cursor-grabbing focus:outline-none shrink-0 touch-none">
            <GripVertical size={18} />
          </button>
          <div className="w-16 h-12 rounded-lg overflow-hidden border border-gray-200 mr-3 shrink-0 relative">
            <img src={getImageSrc(p.images?.[0], 'medium')} className="w-full h-full object-cover" alt="" loading="lazy" />
          </div>
          <div className="min-w-0 flex-1 overflow-hidden">
            <h4 className="font-bold text-gray-900 group-hover:text-blue-600 transition text-sm md:text-base truncate block" title={p.title}>{p.title}</h4>
            <div className="flex items-center text-[10px] md:text-xs text-gray-400 mt-0.5">
              <MapPin size={10} className="mr-1 shrink-0" />
              <span className="truncate">{p.location?.city || (p as unknown as { city?: string }).city || 'N/A'}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Desktop Owner Phone Column */}
      <div className="hidden md:flex md:w-44 md:px-4 md:py-4 md:items-center shrink-0">
        {p.ownerPhone ? (
          <a 
            href={`tel:${p.ownerPhone}`} 
            className="text-xs font-bold text-gray-600 hover:text-blue-600 bg-gray-100 hover:bg-blue-50 border border-gray-200 hover:border-blue-200 px-2.5 py-1.5 rounded-lg flex items-center gap-1.5 transition-all whitespace-nowrap"
          >
            <span className="text-[10px]">📞</span> {p.ownerPhone}
          </a>
        ) : (
          <span className="text-gray-300 text-xs font-bold">—</span>
        )}
      </div>

      {/* Desktop Documents Column */}
      <div className="hidden md:flex md:w-32 md:px-4 md:py-4 md:items-center md:justify-center md:gap-3 shrink-0">
        {p.features?.propertyPlan ? (
          <div className="relative">
            <button
              type="button"
              onClick={() => setActivePlanMenu(!activePlanMenu)}
              title="Plan de la propriété"
              className="p-2 bg-blue-50 border border-blue-100 text-blue-600 rounded-xl hover:bg-blue-600 hover:text-white transition shadow-sm outline-none"
            >
              <FileText size={16} />
            </button>
            {activePlanMenu && (
              <>
                <div className="fixed inset-0 z-40 bg-transparent" onClick={() => setActivePlanMenu(false)} />
                <div className="absolute top-full left-1/2 -translate-x-1/2 mt-1.5 z-50 bg-white border border-gray-150 rounded-xl shadow-xl p-1 min-w-[140px] text-xs font-bold text-gray-700 animate-scale-in">
                  <a
                    href={p.features.propertyPlan}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => setActivePlanMenu(false)}
                    className="flex items-center gap-2 px-3 py-2 hover:bg-blue-50 hover:text-blue-600 rounded-lg transition-colors"
                  >
                    <Eye size={14} /> Voir le PDF
                  </a>
                  <a
                    href={getDownloadUrl(p.features.propertyPlan)}
                    onClick={() => setActivePlanMenu(false)}
                    className="flex items-center gap-2 px-3 py-2 hover:bg-blue-50 hover:text-blue-600 rounded-lg transition-colors border-t border-gray-50"
                  >
                    <Download size={14} /> Télécharger
                  </a>
                </div>
              </>
            )}
          </div>
        ) : (
          <span className="text-gray-300 text-xs">-</span>
        )}

        {p.features?.ownerPaper ? (
          <div className="relative">
            <button
              type="button"
              onClick={() => setActivePaperMenu(!activePaperMenu)}
              title="Titre bleu / Papier de propriété"
              className="p-2 bg-purple-50 border border-purple-100 text-purple-600 rounded-xl hover:bg-purple-600 hover:text-white transition shadow-sm outline-none"
            >
              <Shield size={16} />
            </button>
            {activePaperMenu && (
              <>
                <div className="fixed inset-0 z-40 bg-transparent" onClick={() => setActivePaperMenu(false)} />
                <div className="absolute top-full left-1/2 -translate-x-1/2 mt-1.5 z-50 bg-white border border-gray-150 rounded-xl shadow-xl p-1 min-w-[140px] text-xs font-bold text-gray-700 animate-scale-in">
                  <a
                    href={p.features.ownerPaper}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => setActivePaperMenu(false)}
                    className="flex items-center gap-2 px-3 py-2 hover:bg-purple-50 hover:text-purple-600 rounded-lg transition-colors"
                  >
                    <Eye size={14} /> Voir le PDF
                  </a>
                  <a
                    href={getDownloadUrl(p.features.ownerPaper)}
                    onClick={() => setActivePaperMenu(false)}
                    className="flex items-center gap-2 px-3 py-2 hover:bg-purple-50 hover:text-purple-600 rounded-lg transition-colors border-t border-gray-50"
                  >
                    <Download size={14} /> Télécharger
                  </a>
                </div>
              </>
            )}
          </div>
        ) : (
          <span className="text-gray-300 text-xs">-</span>
        )}
      </div>

      {/* Desktop Price Column */}
      <div className="hidden md:block md:w-44 md:px-4 md:py-4 shrink-0">
        <span className="font-bold text-gray-900 bg-gray-100 px-3 py-1 rounded-lg border border-gray-200 text-sm whitespace-nowrap">
          <Price amount={p.price} priceType={p.priceType} />
          {p.listingType === 'rent' && <span className="text-[10px] text-gray-400 ml-0.5"> / Mois</span>}
        </span>
      </div>

      {/* Desktop Status & Type Row */}
      <div className="hidden md:flex md:items-center md:justify-start md:gap-4 md:w-48 md:px-4 md:py-4 shrink-0">
        <div className="flex gap-2 items-center">
          {/* Only show status badge when not 'available' */}
          {p.status === 'sold' && <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-bold bg-red-100 text-red-800">Vendu</span>}
          {p.status === 'rented' && <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-bold bg-orange-100 text-orange-800">Loué</span>}
          <span className={`text-[10px] font-extrabold uppercase tracking-wider whitespace-nowrap ${p.listingType === 'sale' ? 'text-blue-600' : 'text-green-600'}`}>
            {p.listingType === 'sale' ? 'Vente' : 'Location'}
          </span>
        </div>
        <div className="hidden lg:flex items-center whitespace-nowrap">
          <div className="flex text-yellow-400 mr-1.5">
            <Star size={11} fill="currentColor" />
          </div>
          <span className="text-[10px] text-gray-400 font-bold">{p.averageRating || 0}</span>
        </div>
      </div>

      {/* Desktop Rendez-vous Column */}
      <div className="hidden md:flex md:w-36 md:px-4 md:py-4 md:items-center md:justify-center shrink-0">
        {appointmentsCount > 0 ? (
          <button
            onClick={() => openHistoryModal(p)}
            className="group/btn flex flex-col items-center gap-1 px-3 py-2 rounded-xl border border-emerald-100 bg-emerald-50 hover:bg-emerald-600 hover:border-emerald-600 transition-all active:scale-95 outline-none w-full"
            title="Voir l'historique des rendez-vous"
          >
            <div className="flex items-center gap-1.5">
              <Calendar size={12} className="text-emerald-500 group-hover/btn:text-white transition-colors" />
              <span className="text-sm font-black text-emerald-700 group-hover/btn:text-white transition-colors">{appointmentsCount}</span>
            </div>
            <div className="flex items-center gap-1">
              {propertyAppointments.filter((a: Appointment) => a.status === 'pending').length > 0 && (
                <span className="w-1.5 h-1.5 rounded-full bg-yellow-400"></span>
              )}
              {propertyAppointments.filter((a: Appointment) => a.status === 'accepted').length > 0 && (
                <span className="w-1.5 h-1.5 rounded-full bg-green-500"></span>
              )}
              {propertyAppointments.filter((a: Appointment) => a.status === 'rejected').length > 0 && (
                <span className="w-1.5 h-1.5 rounded-full bg-red-400"></span>
              )}
            </div>
          </button>
        ) : (
          <span className="text-gray-300 text-xs font-bold">—</span>
        )}
      </div>

      {/* Desktop Actions */}
      <div className="hidden md:flex md:items-center md:justify-end md:gap-2.5 md:w-44 md:px-4 md:py-4 shrink-0">
        {/* Quick Status Toggle */}
        <button
          type="button"
          onClick={() => handleQuickStatusChange(
            p.id,
            p.status === 'available'
              ? (p.listingType === 'rent' ? 'rented' : 'sold')
              : 'available'
          )}
          title={
            p.status === 'available'
              ? p.listingType === 'rent' ? 'Marquer comme loué' : 'Marquer comme vendu'
              : 'Marquer comme disponible'
          }
          className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg border font-bold text-[10px] transition-all active:scale-95 shrink-0 ${
            p.status === 'available'
              ? p.listingType === 'rent'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-orange-50 hover:border-orange-200 hover:text-orange-600'
                : 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-red-50 hover:border-red-200 hover:text-red-600'
              : p.status === 'rented'
                ? 'bg-orange-50 border-orange-200 text-orange-700 hover:bg-emerald-50 hover:border-emerald-200 hover:text-emerald-700'
                : 'bg-red-50 border-red-200 text-red-700 hover:bg-emerald-50 hover:border-emerald-200 hover:text-emerald-700'
          }`}
        >
          <span className="text-xs">{p.status === 'available' ? '✅' : p.status === 'rented' ? '🟠' : '🔴'}</span>
          <span className="hidden lg:inline">{p.status === 'available' ? 'Dispo' : p.status === 'rented' ? 'Loué' : 'Vendu'}</span>
        </button>
        <button 
          onClick={() => openEditModal(p)} 
          className="w-9 h-9 flex items-center justify-center bg-blue-50 border border-blue-100 text-blue-600 rounded-lg hover:bg-blue-600 hover:text-white transition-all shadow-sm font-bold active:scale-95 shrink-0"
        >
          <Edit size={14} />
        </button>
        <button 
          onClick={() => handleDelete(p.id)} 
          className="w-9 h-9 flex items-center justify-center bg-gray-50 border border-gray-100 text-gray-400 rounded-lg hover:border-red-500 hover:text-red-500 transition-all shadow-sm font-bold active:scale-95 shrink-0"
        >
          <Trash2 size={14} />
        </button>
      </div>
    </div>
  );
});

export default SortablePropertyItem;
