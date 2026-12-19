import React, { useState, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { GripVertical, MapPin, Trash2, Search, Plus, Image as ImageIcon, List } from 'lucide-react';
import {
  DndContext, closestCenter, KeyboardSensor, MouseSensor, TouchSensor, useSensor, useSensors, DragOverlay, type DragStartEvent
} from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { restrictToVerticalAxis } from '@dnd-kit/modifiers';
import { Property, PropertyType, User, ClientDemand } from '@/types';
import Pagination from '@/components/ui/Pagination';
import Price from '@/components/common/Price';
import PropertyModal from './PropertyModal';
import { getImageSrc } from '@/utils/imageUtils';
import { usePropertiesManagement } from '../hooks/usePropertiesManagement';
import SortablePropertyItem from './SortablePropertyItem';
import CustomDropdown from './CustomDropdown';
import PropertyAppointmentHistoryModal from './PropertyAppointmentHistoryModal';

interface PropertiesManagementProps {
  properties: Property[];
  setProperties: React.Dispatch<React.SetStateAction<Property[]>>;
  availableLocations: string[];
  showNotification: (type: 'success' | 'error' | 'info' | 'warning', message: string, options?: { duration?: number }) => void;
  user: User | null;
  clientDemands?: ClientDemand[];
}

const PropertiesManagement = ({
  properties,
  setProperties,
  availableLocations,
  showNotification,
  clientDemands = []
}: PropertiesManagementProps) => {
  const mgmt = usePropertiesManagement({ properties, setProperties, availableLocations, showNotification, clientDemands });
  const {
    appointments,
    showModal, setShowModal,
    isEditing,
    historyProperty, setHistoryProperty,
    historyStatusFilter, setHistoryStatusFilter,
    handleUpdateStatus,
    handleDeleteAppointment,
    formatDate,
    propertyCityFilter, setPropertyCityFilter,
    propertySearchQuery, setPropertySearchQuery,
    propertyTypeFilter, setPropertyTypeFilter,
    propertyStatusFilter, setPropertyStatusFilter,
    propertyListingTypeFilter, setPropertyListingTypeFilter,
    propertyCurrentPage, setPropertyCurrentPage,
    isAdminShowAll, setIsAdminShowAll,
    propertiesPerPage,
    deleteConfirmId, setDeleteConfirmId,
    cityOptions,
    typeOptions,
    formData, setFormData,
    gpsInput, setGpsInput,
    formErrors,
    clearError,
    openAddModal,
    openEditModal,
    handleDelete,
    handleQuickStatusChange,
    confirmDelete,
    handleSave,
    handleImageUpload,
    handleImagesReorder,
    removeImage,
    handleLocationChange,
    sortedProperties,
    paginatedProperties,
    totalPages,
    isDragReorderEnabled,
    handleDragEnd
  } = mgmt;

  const [activeDragId, setActiveDragId] = useState<string | null>(null);
  const activeDragProperty = activeDragId ? paginatedProperties.find(p => p.id === activeDragId) : null;

  const sensors = useSensors(
    useSensor(MouseSensor, {
      activationConstraint: {
        distance: 4,
      },
    }),
    useSensor(TouchSensor, {
      activationConstraint: {
        delay: 150,
        tolerance: 5,
      },
    }),
    useSensor(KeyboardSensor)
  );

  const handleDragStart = useCallback((event: DragStartEvent) => {
    setActiveDragId(String(event.active.id));
  }, []);

  const onDragEnd = useCallback((event: any) => {
    setActiveDragId(null);
    handleDragEnd(event);
  }, [handleDragEnd]);

  return (
    <div className="animate-fade-in-up space-y-6">
      <div className="flex flex-col xl:flex-row justify-between items-start xl:items-center gap-4">
        <div>
          <h2 className="text-xl md:text-2xl font-bold text-gray-900">Gestion des Propriétés</h2>
          <p className="text-xs md:text-sm text-gray-500 mt-0.5">
            {properties.length} {properties.length > 1 ? 'propriétés enregistrées' : 'propriété enregistrée'} dans votre portefeuille
          </p>
        </div>
        <div className="flex flex-col sm:flex-row flex-wrap gap-2 w-full xl:w-auto items-stretch sm:items-center">
          {/* Location Filter */}
          <div className="relative w-full sm:w-36 lg:w-40">
            <CustomDropdown
              value={propertyCityFilter}
              onChange={setPropertyCityFilter}
              options={cityOptions}
              placeholder="Toutes les villes"
            />
          </div>

          {/* Type Filter */}
          <div className="relative w-full sm:w-36 lg:w-40">
            <CustomDropdown
              value={propertyTypeFilter}
              onChange={(v) => setPropertyTypeFilter(v as PropertyType | 'all')}
              options={typeOptions}
              placeholder="Tous les types"
            />
          </div>
          {/* Status Filter */}
          <div className="relative w-full sm:w-36 lg:w-40">
            <CustomDropdown
              value={propertyStatusFilter}
              onChange={(v) => setPropertyStatusFilter(v as 'all' | 'available' | 'sold' | 'rented')}
              options={[
                { value: 'all', label: 'Tous les statuts' },
                { value: 'available', label: '✅ Disponible' },
                { value: 'sold', label: '🔴 Vendu' },
                { value: 'rented', label: '🟠 Loué' },
              ]}
              placeholder="Tous les statuts"
            />
          </div>
          {/* Listing Type Filter (Sale / Rent) */}
          <div className="relative w-full sm:w-36 lg:w-40">
            <CustomDropdown
              value={propertyListingTypeFilter}
              onChange={(v) => setPropertyListingTypeFilter(v as 'all' | 'sale' | 'rent')}
              options={[
                { value: 'all', label: 'Toutes les offres' },
                { value: 'sale', label: '🔵 À Vendre' },
                { value: 'rent', label: '🟢 À Louer' },
              ]}
              placeholder="Toutes les offres"
            />
          </div>

          <button 
            onClick={openAddModal} 
            className="w-full sm:w-auto bg-blue-600 text-white px-4 py-2.5 rounded-xl font-bold flex items-center justify-center shadow-lg shadow-blue-600/20 active:scale-95 transition-all shrink-0 text-sm"
          >
            <Plus size={18} className="mr-1.5" /> Ajouter
          </button>
        </div>
      </div>

      <div className="relative">
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={20} />
        <input 
          type="text" 
          placeholder="Rechercher par nom ou ville..." 
          value={propertySearchQuery} 
          onChange={e => setPropertySearchQuery(e.target.value)} 
          className="w-full pl-12 pr-4 py-3.5 border-gray-100 border rounded-xl bg-white shadow-sm focus:border-blue-400 focus:ring-4 focus:ring-blue-400/5 outline-none transition-all" 
        />
      </div>

      <div className="flex items-center justify-between gap-3 bg-gradient-to-r from-blue-50/80 via-teal-50/40 to-blue-50/80 border border-blue-100 text-blue-900 rounded-xl px-4 py-2.5 text-xs font-medium shadow-sm">
        <div className="flex items-center gap-2">
          <span className="text-amber-500 text-sm">⭐</span>
          <span>
            <strong>Ordre d'affichage des biens :</strong> Le numéro <strong>#1</strong> s'affiche en premier sur le site public. Utilisez les boutons <strong>🔝 1er</strong>, <strong>⬆️</strong>, <strong>⬇️</strong> ou tapez directement la position souhaitée.
          </span>
        </div>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden w-full">
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragStart={handleDragStart} onDragEnd={onDragEnd} modifiers={[restrictToVerticalAxis]}>
          <div className="flex flex-col overflow-x-auto custom-scrollbar w-full">
            {/* Table header: 2xl+ only (see SortablePropertyItem); below that rows render as cards. */}
            <div className="hidden 2xl:grid 2xl:grid-cols-[160px_minmax(180px,1.2fr)_120px_75px_130px_120px_130px_180px] 2xl:items-center bg-gray-50 border-b border-gray-100 py-3 text-xs uppercase font-bold text-gray-500 w-full min-w-[1095px]">
              <div className="px-3">Priorité</div>
              <div className="px-4">Propriété</div>
              <div className="px-3">Propriétaire</div>
              <div className="px-2 text-center" title="Documents">Docs</div>
              <div className="px-3">Prix</div>
              <div className="px-3">Infos</div>
              <div className="px-3 text-center whitespace-nowrap">Rendez-vous</div>
              <div className="px-3 text-right whitespace-nowrap">Actions</div>
            </div>
            
            <SortableContext items={paginatedProperties.map(p => p.id)} strategy={verticalListSortingStrategy}>
              {paginatedProperties.length === 0 ? (
                <div className="p-16 text-center text-gray-400">
                   <ImageIcon className="mx-auto mb-4 opacity-20" size={64} />
                   <p className="font-bold">Aucune propriété trouvée</p>
                </div>
              ) : (
                paginatedProperties.map((p, index) => (
                  <SortablePropertyItem
                    key={p.id}
                    p={p}
                    openEditModal={openEditModal}
                    handleDelete={handleDelete}
                    handleQuickStatusChange={handleQuickStatusChange}
                    openHistoryModal={setHistoryProperty}
                    index={index}
                    globalPosition={p.displayOrder || index + 1}
                    totalProperties={properties.length}
                    onMoveToTop={mgmt.handleMoveToTop}
                    onMoveToBottom={mgmt.handleMoveToBottom}
                    onMoveUp={mgmt.handleMoveUp}
                    onMoveDown={mgmt.handleMoveDown}
                    onSetPosition={mgmt.handleSetPosition}
                    isReordering={Boolean(mgmt.reorderingId)}
                    reorderingId={mgmt.reorderingId}
                  />
                ))
              )}
            </SortableContext>
          </div>
          <DragOverlay dropAnimation={{
            duration: 220,
            easing: 'cubic-bezier(0.2, 0, 0, 1)',
          }}>
            {activeDragProperty ? (
              <div className="bg-white/95 backdrop-blur-md rounded-2xl shadow-2xl border-2 border-brand-teal ring-4 ring-brand-teal/15 p-4 flex items-center justify-between gap-4 max-w-2xl cursor-grabbing select-none">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="p-2 text-brand-teal cursor-grabbing shrink-0">
                    <GripVertical size={20} />
                  </div>
                  <div className="w-14 h-14 rounded-xl overflow-hidden border border-gray-200 shrink-0 shadow-sm">
                    <img src={getImageSrc(activeDragProperty.images?.[0], 'thumb')} className="w-full h-full object-cover" alt="" />
                  </div>
                  <div className="min-w-0">
                    <h4 className="font-extrabold text-gray-900 text-sm truncate">{activeDragProperty.title}</h4>
                    <p className="text-xs text-gray-400 flex items-center gap-1 mt-0.5">
                      <MapPin size={11} className="text-brand-teal" />
                      <span>{activeDragProperty.location?.city || 'N/A'}</span>
                    </p>
                  </div>
                </div>
                <div className="text-right shrink-0 px-3">
                  <span className="font-extrabold text-brand-dark text-sm">
                    <Price amount={activeDragProperty.price} priceType={activeDragProperty.priceType} />
                  </span>
                  <span className="block text-[10px] font-black text-brand-teal uppercase tracking-wider">
                    {activeDragProperty.listingType === 'sale' ? 'Vente' : 'Location'}
                  </span>
                </div>
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>

        {/* Footer with Pagination and Show All */}
        <div className="px-4 py-3 border-t border-gray-100 bg-white flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs text-gray-500 font-medium whitespace-nowrap">
            Affichage de <span className="font-bold text-gray-900">{(propertyCurrentPage - 1) * propertiesPerPage + 1}</span> à <span className="font-bold text-gray-900">{Math.min(propertyCurrentPage * propertiesPerPage, sortedProperties.length)}</span> sur <span className="font-bold text-gray-900">{sortedProperties.length}</span>
          </div>

          <div className="flex items-center gap-2">
            {/* Show All Toggle Integrated */}
            {sortedProperties.length > propertiesPerPage && (
              <button
                onClick={() => setIsAdminShowAll(!isAdminShowAll)}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-xl border transition-all shadow-sm ${
                  isAdminShowAll 
                    ? 'bg-blue-600 border-blue-600 text-white shadow-blue-200' 
                    : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50'
                }`}
              >
                <List size={13} />
                {isAdminShowAll ? 'Pagination' : 'Afficher tout'}
              </button>
            )}

            {!isAdminShowAll && totalPages > 1 && (
              <Pagination
                currentPage={propertyCurrentPage}
                totalPages={totalPages}
                onPrev={() => setPropertyCurrentPage(prev => Math.max(prev - 1, 1))}
                onNext={() => setPropertyCurrentPage(prev => Math.min(prev + 1, totalPages))}
                onPageSelect={(page) => setPropertyCurrentPage(page)}
              />
            )}
          </div>
        </div>

      </div>

      <PropertyModal
        showModal={showModal}
        setShowModal={setShowModal}
        isEditing={isEditing}
        formData={formData}
        setFormData={setFormData}
        gpsInput={gpsInput}
        setGpsInput={setGpsInput}
        availableLocations={availableLocations}
        handleSave={handleSave}
        handleImageUpload={handleImageUpload}
        removeImage={removeImage}
        onImagesReorder={handleImagesReorder}
        onLocationChange={handleLocationChange}
        errors={formErrors}
        clearError={clearError}
      />

      {deleteConfirmId && createPortal(
        <div className="fixed inset-0 bg-black/60 z-[60] flex items-center justify-center p-4 backdrop-blur-sm">
          <div className="bg-white rounded-3xl w-full max-w-md p-8 text-center animate-bounce-in shadow-2xl">
            <div className="w-20 h-20 bg-red-50 text-red-500 rounded-full flex items-center justify-center mx-auto mb-6">
              <Trash2 size={40} />
            </div>
            <h3 className="text-2xl font-bold text-gray-900 mb-2">Supprimer ?</h3>
            <p className="text-gray-500 text-sm mb-8">Cette action est irréversible. Toutes les données de cette propriété seront perdues.</p>
            <div className="flex space-x-3">
              <button onClick={() => setDeleteConfirmId(null)} className="flex-1 px-4 py-4 bg-gray-100 text-gray-600 font-bold rounded-2xl hover:bg-gray-200 transition">Annuler</button>
              <button onClick={confirmDelete} className="flex-1 px-4 py-4 bg-red-500 text-white font-bold rounded-2xl hover:bg-red-600 transition shadow-lg shadow-red-500/20">Supprimer</button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {historyProperty && createPortal(
        <PropertyAppointmentHistoryModal
          historyProperty={historyProperty}
          appointments={appointments}
          historyStatusFilter={historyStatusFilter}
          setHistoryStatusFilter={setHistoryStatusFilter}
          setHistoryProperty={setHistoryProperty}
          handleUpdateStatus={handleUpdateStatus}
          handleDeleteAppointment={handleDeleteAppointment}
          formatDate={formatDate}
        />,
        document.body
      )}
    </div>
  );
};

export default PropertiesManagement;
