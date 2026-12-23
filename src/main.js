import { registerGoogleSync, getSnapshotFromGoogle, saveAppSettingsToGoogle, saveEmployeeToGoogle, saveInspectionToGoogle, archiveEmployeeInGoogle, deleteEmployeeInGoogle, uploadEmployeePhoto } from './googleIntegration.js';
import { googleScriptConfig } from './config.js';

const trackingParameters = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'];
const cleanUrl = new URL(window.location.href);
trackingParameters.forEach((parameter) => cleanUrl.searchParams.delete(parameter));
if (cleanUrl.href !== window.location.href) {
  window.history.replaceState({}, '', `${cleanUrl.pathname}${cleanUrl.search}${cleanUrl.hash}`);
}

const app = document.getElementById('app');
let googleSyncError = '';
let localSaveError = '';
const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
}[character]));

const todayISO = () => {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};
const sixMonthsAgoISO = () => {
  const date = new Date();
  date.setMonth(date.getMonth() - 6);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};
const formatDate = (dateString) => {
  if (!dateString) return '—';
  const dateValue = String(dateString).slice(0, 10);
  const date = new Date(`${dateValue}T12:00:00`);
  if (!Number.isFinite(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).format(date);
};

const baseSections = [
  {
    name: 'Entrance, wardrobe and minibar',
    items: [
      { id: 'entrance-1', label: 'Entrance door, lock and handle', points: 2 },
      { id: 'entrance-2', label: 'Light switches', points: 1 },
      { id: 'entrance-3', label: 'Wardrobe and hangers', points: 2 },
      { id: 'entrance-4', label: 'Luggage rack', points: 1 },
      { id: 'entrance-5', label: 'Minibar clean, stocked and working', points: 4 },
    ],
  },
  {
    name: 'Desk, table and coffee facilities',
    items: [
      { id: 'desk-1', label: 'Desk and tabletop clean', points: 2 },
      { id: 'desk-2', label: 'Coffee machine and kettle clean', points: 3 },
      { id: 'desk-3', label: 'Cups, glasses and teaspoons clean', points: 3 },
      { id: 'desk-4', label: 'Coffee, tea and sugar stocked', points: 3 },
      { id: 'desk-5', label: 'Guest information and amenities', points: 2 },
      { id: 'desk-6', label: 'Chairs clean and correctly positioned', points: 2 },
    ],
  },
  {
    name: 'Bedroom furniture and dusting',
    items: [
      { id: 'furniture-1', label: 'Bedside tables and drawers', points: 3 },
      { id: 'furniture-2', label: 'Lamps and switches', points: 2 },
      { id: 'furniture-3', label: 'Windowsills and curtains', points: 2 },
      { id: 'furniture-4', label: 'Mirrors and furniture', points: 3 },
      { id: 'furniture-5', label: 'All accessible surfaces dust-free', points: 5 },
    ],
  },
  {
    name: 'Bed presentation',
    items: [
      { id: 'bed-1', label: 'Mattress and mattress protector', points: 3 },
      { id: 'bed-2', label: 'Sheets clean and stain-free', points: 4 },
      { id: 'bed-3', label: 'Linen smooth and wrinkle-free', points: 3 },
      { id: 'bed-4', label: 'Pillows and pillowcases', points: 3 },
      { id: 'bed-5', label: 'Duvet clean and correctly presented', points: 3 },
      { id: 'bed-6', label: 'Bed correctly made and aligned', points: 2 },
      { id: 'bed-7', label: 'Under and around bed clean', points: 2 },
    ],
  },
  {
    name: 'Bathroom',
    items: [
      { id: 'bath-1', label: 'Washbasin, taps and countertop', points: 3 },
      { id: 'bath-2', label: 'Mirror clean and streak-free', points: 2 },
      { id: 'bath-3', label: 'Toilet, including underneath and behind', points: 4 },
      { id: 'bath-4', label: 'Shower, glass, tiles and drain', points: 5 },
      { id: 'bath-5', label: 'Chrome clean and free from watermarks', points: 2 },
      { id: 'bath-6', label: 'Vanity box clean and complete', points: 2 },
      { id: 'bath-7', label: 'Bathroom glasses clean, polished and stocked', points: 2 },
      { id: 'bath-8', label: 'Towels and bathmat', points: 3 },
      { id: 'bath-9', label: 'Toiletries and toilet paper', points: 1 },
      { id: 'bath-10', label: 'Waste bin empty and clean', points: 1 },
    ],
  },
  {
    name: 'Floors and carpets',
    items: [
      { id: 'floor-1', label: 'Hard floors vacuumed and mopped', points: 3 },
      { id: 'floor-2', label: 'Carpets vacuumed and clean', points: 3 },
      { id: 'floor-3', label: 'Under carpets clean', points: 2 },
      { id: 'floor-4', label: 'Corners, edges and under accessible furniture', points: 1 },
      { id: 'floor-5', label: 'Skirting boards clean', points: 1 },
    ],
  },
  {
    name: 'Final presentation and exit',
    items: [
      { id: 'final-1', label: 'Overall room presentation', points: 2 },
      { id: 'final-2', label: 'Lighting and room temperature', points: 1 },
      { id: 'final-3', label: 'Curtains correctly positioned', points: 1 },
      { id: 'final-4', label: 'No cleaning equipment or belongings left behind; final visual check', points: 1 },
    ],
  },
];

const defaultEmployees = [
  { id: 'emp-1', name: 'Noor van Dijk', startDate: '2024-01-15', contractType: 'Permanent', active: true, status: 'active', isArchived: false, albumFolderId: '', photos: [] },
  { id: 'emp-2', name: 'Samira El Amrani', startDate: '2024-03-04', contractType: 'Fixed-term', active: true, status: 'active', isArchived: false, albumFolderId: '', photos: [] },
  { id: 'emp-3', name: 'Luca de Vries', startDate: '2024-06-10', contractType: 'On-call', active: true, status: 'active', isArchived: false, albumFolderId: '', photos: [] },
  { id: 'emp-4', name: 'Ari Hassan', startDate: '2024-08-12', contractType: 'Permanent', active: false, status: 'inactive', isArchived: true, albumFolderId: '', photos: [] },
];

const rooms = [
  ...['Superior', 'Superior', 'Superior', 'Comfort', 'Comfort', 'Superior', 'Comfort', 'Superior', 'Comfort', 'Comfort', 'Comfort', 'Superior', 'Superior', 'Suite', 'Superior']
    .map((category, index) => ({ number: String(101 + index), floor: 1, category })),
  ...['Superior', 'Suite', 'Superior', 'Superior', 'Comfort', 'Superior', 'Comfort', 'Superior', 'Comfort', 'Comfort', 'Comfort', 'Superior', 'Comfort', 'Comfort', 'Comfort']
    .map((category, index) => ({ number: String(201 + index), floor: 2, category })),
  ...['Superior', 'Suite', 'Suite', 'Comfort', 'Superior', 'Superior', 'Superior', 'Comfort', 'Superior', 'Comfort', 'Comfort', 'Comfort', 'Superior']
    .map((category, index) => ({ number: String(301 + index), floor: 3, category })),
];

const standardRoomTimes = { Comfort: 30, Superior: 40, Suite: 50 };
const timePlannerRoomTypes = [
  { key: 'comfort', label: 'Comfort', minutes: standardRoomTimes.Comfort },
  { key: 'superior', label: 'Superior', minutes: standardRoomTimes.Superior },
  { key: 'suite', label: 'Suite', minutes: standardRoomTimes.Suite },
];
const timePlannerStayoverTypes = [
  { key: 'stayover', label: 'Regular stayover', minutes: 10 },
  { key: 'stayoverLinenChange', label: 'Stayover with linen change', minutes: 20 },
];
const timePlannerExtras = [
  { key: 'twin', label: 'Twin setup', minutes: 10 },
  { key: 'double', label: 'Double setup', minutes: 10 },
  { key: 'extraBed', label: 'Extra bed', minutes: 15 },
  { key: 'babyBed', label: 'Baby bed', minutes: 15 },
];
const timePlannerTrolleyMinutes = 30;
const timePlannerLunchMinutes = 30;
const getRoomTimeStandard = (roomNumber) => {
  const room = rooms.find((currentRoom) => currentRoom.number === String(roomNumber));
  return room ? { category: room.category, minutes: standardRoomTimes[room.category] } : null;
};
const formatTimeVariance = (actualMinutes, standardMinutes) => {
  const variance = actualMinutes - standardMinutes;
  if (variance === 0) return 'On standard';
  return variance > 0 ? `${variance} min over standard` : `${Math.abs(variance)} min under standard`;
};
const getInspectionTiming = (inspection) => {
  if (inspection.timeSpentMinutes === '' || inspection.timeSpentMinutes === null || inspection.timeSpentMinutes === undefined) return null;
  const actualMinutes = Number(inspection.timeSpentMinutes);
  const roomStandard = getRoomTimeStandard(inspection.room);
  const standardMinutes = Number(inspection.standardTimeMinutes) || roomStandard?.minutes;
  if (!Number.isFinite(actualMinutes) || !standardMinutes) return null;
  return {
    actualMinutes,
    standardMinutes,
    category: inspection.roomCategory || roomStandard?.category || 'Room',
    varianceMinutes: actualMinutes - standardMinutes,
  };
};

const defaultSupervisors = ['Ava Jansen', 'Milan de Boer', 'Sophie Vermeer'];

const defaultState = {
  currentView: 'dashboard',
  workingDate: todayISO(),
  employees: defaultEmployees,
  supervisors: defaultSupervisors,
  inspections: [],
  timePlan: [],
  version: 'HVN-100-v2',
  sections: JSON.parse(JSON.stringify(baseSections)),
  activeSection: 0,
  draftSections: JSON.parse(JSON.stringify(baseSections)),
};

const loadState = () => {
  const storageKey = 'vhis-state';
  const legacyStorageKey = 'hotel-v-state';
  const legacyRaw = localStorage.getItem(legacyStorageKey);
  if (!localStorage.getItem(storageKey) && legacyRaw) {
    localStorage.setItem(storageKey, legacyRaw);
  }
  const raw = localStorage.getItem(storageKey);
  if (!raw) return structuredClone(defaultState);

  try {
    const parsed = JSON.parse(raw);
    return {
      ...structuredClone(defaultState),
      ...parsed,
      workingDate: todayISO(),
      currentView: parsed.currentView === 'rooms' ? 'dashboard' : parsed.currentView,
      employees: Array.isArray(parsed.employees) ? parsed.employees : defaultEmployees,
      timePlan: Array.isArray(parsed.timePlan)
        ? parsed.timePlan.map((row) => {
          const hasStayoverCounts = Object.prototype.hasOwnProperty.call(row, 'stayover')
            || Object.prototype.hasOwnProperty.call(row, 'stayoverLinenChange');
          return {
            ...row,
            startTime: row.startTime ?? '08:00',
            stayover: row.stayover ?? (hasStayoverCounts
              ? 0
              : (Number(row.stayoverComfort) || 0) + (Number(row.stayoverSuperior) || 0) + (Number(row.stayoverSuite) || 0)),
            stayoverLinenChange: row.stayoverLinenChange ?? 0,
          };
        })
        : [],
      supervisors: Array.isArray(parsed.supervisors) ? parsed.supervisors : defaultSupervisors,
      sections: /^HVN-100-v(?:[2-9]|[1-9][0-9]+)/.test(parsed.version || '') && parsed.sections?.length
        ? parsed.sections
        : JSON.parse(JSON.stringify(baseSections)),
      draftSections: /^HVN-100-v(?:[2-9]|[1-9][0-9]+)/.test(parsed.version || '') && parsed.draftSections?.length
        ? parsed.draftSections
        : JSON.parse(JSON.stringify(baseSections)),
    };
  } catch {
    return structuredClone(defaultState);
  }
};

let state = loadState();
const viewHistory = [];
let generatedReport = null;
let selectedHistoryRoom = '';
let selectedHistoryEmployee = '';

const saveState = () => {
  try {
    localStorage.setItem('vhis-state', JSON.stringify(state));
    localSaveError = '';
    const status = document.querySelector('.google-sync-status');
    if (status) {
      status.textContent = googleSyncError || (googleScriptConfig.enabled ? 'Google sync enabled' : 'Google sync not configured');
      status.classList.remove('storage-error');
    }
    return true;
  } catch (error) {
    localSaveError = error.name === 'QuotaExceededError' || error.name === 'NS_ERROR_DOM_QUOTA_REACHED'
      ? 'Browser storage is full. Remove some saved photos to continue saving.'
      : 'Could not save changes in this browser.';
    console.error(localSaveError, error);
    const status = document.querySelector('.google-sync-status');
    if (status) {
      status.textContent = localSaveError;
      status.classList.add('storage-error');
    }
    return false;
  }
};

const normalizeEmployee = (employee) => ({
  ...employee,
  id: employee.id || crypto.randomUUID(),
  name: employee.name || 'Unnamed employee',
  startDate: employee.startDate || todayISO(),
  contractType: employee.contractType || '',
  active: employee.active !== false && employee.status !== 'inactive',
  status: employee.status || (employee.active === false ? 'inactive' : 'active'),
  isArchived: employee.isArchived === true || String(employee.isArchived).toUpperCase() === 'TRUE',
  albumFolderId: employee.albumFolderId || '',
  photos: Array.isArray(employee.photos) ? employee.photos : [],
});

const getEmployee = (id) => state.employees.find((employee) => employee.id === id);

const getEmployeeAlbum = (employee) => Array.isArray(employee?.photos) ? employee.photos : [];

const parseJsonField = (value, fallback) => {
  if (Array.isArray(value) || (value && typeof value === 'object')) return value;
  if (typeof value !== 'string' || !value) return fallback;
  try {
    return JSON.parse(value);
  } catch (error) {
    console.error('Could not parse data from Google Sheets.', error);
    return fallback;
  }
};

const syncSharedDataFromGoogle = async () => {
  if (!googleScriptConfig.enabled) return;

  try {
    const snapshot = await getSnapshotFromGoogle();
    if (!snapshot?.ok) throw new Error(snapshot?.message || 'Could not load shared Google data.');
    if (Array.isArray(snapshot.settings?.supervisors)) {
      state.supervisors = snapshot.settings.supervisors;
    }

    const existingEmployees = new Map(state.employees.map((employee) => [employee.id, employee]));
    const photosById = new Map((snapshot.photos || []).map((photo) => [photo.photoId, {
      id: photo.photoId,
      name: photo.fileName,
      url: photo.url,
      driveUrl: photo.url,
      uploadedAt: photo.uploadedAt,
      category: photo.category || '',
      issue: photo.issue || '',
      itemId: photo.itemId || '',
      description: photo.description || '',
      responsibility: photo.responsibility || '',
      date: photo.date || '',
      room: photo.room || '',
      employeeId: photo.employeeId,
      storedInGoogle: true,
      googleId: photo.driveFileId,
    }]));
    const photosByEmployee = new Map();
    for (const photo of photosById.values()) {
      const photos = photosByEmployee.get(photo.employeeId) || [];
      photos.push(photo);
      photosByEmployee.set(photo.employeeId, photos);
    }

    state.employees = (snapshot.employees || []).map((employee) => {
      const localPhotos = getEmployeeAlbum(existingEmployees.get(employee.id));
      const cloudPhotos = photosByEmployee.get(employee.id) || [];
      const mergedPhotos = new Map([...localPhotos, ...cloudPhotos].map((photo) => [photo.id, photo]));
      return normalizeEmployee({ ...employee, photos: [...mergedPhotos.values()] });
    });

    const photoForInspection = (photo) => {
      const cloudPhoto = photosById.get(photo.id);
      return cloudPhoto ? { ...photo, ...cloudPhoto } : photo;
    };
    state.inspections = (snapshot.records || []).map((record) => {
      const results = parseJsonField(record.results, []);
      const corrections = parseJsonField(record.corrections, []);
      return {
        ...record,
        date: record.date ? String(record.date).slice(0, 10) : '',
        room: String(record.room ?? ''),
        percent: Number(record.percent) || 0,
        failed: Number(record.failed) || 0,
        scored: Number(record.scored) || 0,
        possible: Number(record.possible) || 0,
        results: results.map((result) => ({
          ...result,
          correction: result.correction ? {
            ...result.correction,
            photos: (result.correction.photos || []).map(photoForInspection),
          } : null,
        })),
        corrections: corrections.map((correction) => ({
          ...correction,
          photos: (correction.photos || []).map(photoForInspection),
        })),
      };
    });
    saveState();
    clearGoogleSyncError();
  } catch (error) {
    reportGoogleSyncError('Shared data sync failed', error);
  }
};

const setPhotoUploadState = (input, loading, label) => {
  input.disabled = loading;
  const button = input.closest('label');
  if (!button) return;
  button.classList.toggle('photo-uploading', loading);
  button.setAttribute('aria-busy', loading ? 'true' : 'false');
  const labelElement = button.querySelector('.photo-upload-label');
  if (labelElement) labelElement.textContent = label;
};

const compressPhoto = async (file) => {
  const image = new Image();
  const objectUrl = URL.createObjectURL(file);
  try {
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = () => reject(new Error('The selected photo could not be opened.'));
      image.src = objectUrl;
    });

    const scale = Math.min(1, 1600 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.76);
    return {
      dataUrl,
      fileData: dataUrl.split(',')[1],
      mimeType: 'image/jpeg',
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
};

const reportGoogleSyncError = (context, error) => {
  googleSyncError = `${context}: ${error.message || 'Google request failed.'}`;
  console.error(googleSyncError, error);
  const status = document.querySelector('.google-sync-status');
  if (status) {
    status.textContent = localSaveError || googleSyncError;
    status.classList.toggle('storage-error', Boolean(localSaveError));
  }
};

const clearGoogleSyncError = () => {
  googleSyncError = '';
  const status = document.querySelector('.google-sync-status');
  if (status) {
    status.textContent = localSaveError || (googleScriptConfig.enabled ? 'Google sync enabled' : 'Google sync not configured');
    status.classList.toggle('storage-error', Boolean(localSaveError));
  }
};

const syncEmployeeToGoogle = async (employee) => {
  if (!googleScriptConfig.enabled || !employee) return false;

  try {
    const payload = normalizeEmployee(employee);
    delete payload.photos;
    const result = await saveEmployeeToGoogle(payload);
    if (!result?.ok) throw new Error(result?.message || 'Employee sync failed.');
    const albumFolderId = result.employee?.albumFolderId;
    if (albumFolderId && employee.albumFolderId !== albumFolderId) {
      state.employees = state.employees.map((current) => current.id === employee.id
        ? normalizeEmployee({ ...current, albumFolderId })
        : current);
      saveState();
    }
    clearGoogleSyncError();
    return true;
  } catch (error) {
    reportGoogleSyncError('Employee sync failed', error);
    return false;
  }
};

const syncInspectionToGoogle = async (inspection) => {
  if (!googleScriptConfig.enabled || !inspection) return;

  try {
    const cloudInspection = {
      ...inspection,
      results: inspection.results.map((result) => ({
        ...result,
        correction: result.correction ? {
          ...result.correction,
          photos: result.correction.photos.map(({ id, name, driveUrl }) => ({
            id,
            name,
            url: driveUrl || '',
          })),
        } : null,
      })),
      corrections: inspection.corrections.map((correction) => ({
        ...correction,
        photos: correction.photos.map(({ id, name, driveUrl }) => ({
          id,
          name,
          url: driveUrl || '',
        })),
      })),
    };
    const result = await saveInspectionToGoogle(cloudInspection);
    if (!result?.ok) throw new Error(result?.message || 'Inspection sync failed.');
    clearGoogleSyncError();
  } catch (error) {
    reportGoogleSyncError('Inspection sync failed', error);
  }
};

const getSectionTotal = (section) => section.items.reduce((sum, item) => sum + item.points, 0);

const getInspectionResults = (inspectionId) => {
  const result = {};
  const form = document.querySelector(`[data-inspection-id="${inspectionId}"]`);
  if (!form) return result;
  form.querySelectorAll('input[type="radio"]').forEach((input) => {
    const name = input.name.replace('result-', '');
    if (input.checked) result[name] = input.value;
  });
  return result;
};

const renderNavigation = () => {
  const navItems = [
    { key: 'dashboard', label: 'Dashboard' },
    { key: 'inspections', label: 'Inspections' },
    { key: 'employees', label: 'Employees' },
    { key: 'history', label: 'Inspection History' },
    { key: 'time-planner', label: 'Time Planner' },
    { key: 'reports', label: 'Reports' },
    { key: 'settings', label: 'Settings' },
  ];
  const currentLabel = navItems.find((item) => item.key === state.currentView)?.label || 'Dashboard';

  app.innerHTML = `
    <div class="app-shell">
      <aside class="sidebar">
        <div>
          <div class="brand">V<span class="amp">&amp;</span>HIS</div>
          <p class="sidebar-caption">Housekeeping performance</p>
          <div class="tag" style="margin-top: 16px;">Housekeeping</div>
        </div>
        <nav class="desktop-nav" aria-label="Main navigation" style="margin-top: 24px; display:grid; gap:10px;">
          ${navItems.map((item) => `
            <button
              class="btn secondary ${state.currentView === item.key ? 'active' : ''}"
              type="button"
              data-go="${item.key}"
              style="text-align:left; border-radius:10px; background:${state.currentView === item.key ? '#454640' : 'transparent'}; color:${state.currentView === item.key ? '#fff' : '#d6d3ce'}; border:none; min-height:42px;"
            >
              ${item.label}
            </button>
          `).join('')}
        </nav>
        <p class="sidebar-footnote">Housekeeping quality and employee records.</p>
      </aside>

      <div class="app-main">
        <header class="topbar">
          ${state.currentView !== 'dashboard' ? '<button class="btn secondary back-button" type="button" data-back aria-label="Go back" title="Go back">←</button>' : ''}
          <details class="mobile-nav">
            <summary aria-label="Open page navigation">${currentLabel}</summary>
            <nav class="mobile-nav-menu" aria-label="Main navigation">
              ${navItems.map((item) => `
                <button class="mobile-nav-item ${state.currentView === item.key ? 'active' : ''}" type="button" data-go="${item.key}">
                  ${item.label}
                </button>
              `).join('')}
            </nav>
          </details>
          <div class="google-sync-status ${localSaveError ? 'storage-error' : ''}" role="status" aria-live="polite">${localSaveError || googleSyncError || (googleScriptConfig.enabled ? 'Google sync enabled' : 'Google sync not configured')}</div>
          <div class="tag">Housekeeping</div>
        </header>
        <main class="page">
          ${renderCurrentView()}
        </main>
      </div>
    </div>
  `;
};

const renderCurrentView = () => {
  switch (state.currentView) {
    case 'dashboard':
      return renderDashboard();
    case 'inspections':
      return renderInspections();
    case 'employees':
      return renderEmployees();
    case 'history':
      return renderHistory();
    case 'reports':
      return renderReports();
    case 'time-planner':
      return renderTimePlanner();
    case 'settings':
      return renderSettings();
    default:
      return renderDashboard();
  }
};

const createTimePlanRow = () => ({
  id: crypto.randomUUID(),
  employeeId: '',
  startTime: '08:00',
  departureComfort: 0,
  departureSuperior: 0,
  departureSuite: 0,
  stayover: 0,
  stayoverLinenChange: 0,
  twin: 0,
  double: 0,
  extraBed: 0,
  babyBed: 0,
});

const getTimePlanRowMinutes = (row) => (
  timePlannerRoomTypes.reduce((total, roomType) => (
    total
    + (Number(row[`departure${roomType.label}`]) || 0) * roomType.minutes
  ), 0)
  + timePlannerStayoverTypes.reduce((total, stayoverType) => (
    total + (Number(row[stayoverType.key]) || 0) * stayoverType.minutes
  ), 0)
  + timePlannerExtras.reduce((total, extra) => total + (Number(row[extra.key]) || 0) * extra.minutes, 0)
);

const getTimePlanShiftMinutes = (row) => {
  const workloadMinutes = getTimePlanRowMinutes(row);
  return workloadMinutes
    ? workloadMinutes + timePlannerTrolleyMinutes + timePlannerLunchMinutes
    : 0;
};

const getTimePlanFinishTime = (row) => {
  if (!getTimePlanRowMinutes(row)) return '';
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(row.startTime || '');
  if (!match) return '';
  const finishMinutes = Number(match[1]) * 60 + Number(match[2]) + getTimePlanShiftMinutes(row);
  const daysLater = Math.floor(finishMinutes / (24 * 60));
  const timeOfDay = finishMinutes % (24 * 60);
  const finishTime = `${String(Math.floor(timeOfDay / 60)).padStart(2, '0')}:${String(timeOfDay % 60).padStart(2, '0')}`;
  return daysLater ? `${finishTime} (+${daysLater} day${daysLater === 1 ? '' : 's'})` : finishTime;
};

const formatDuration = (minutes) => {
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  if (!hours) return `${remainingMinutes} min`;
  if (!remainingMinutes) return `${hours} hr`;
  return `${hours} hr ${remainingMinutes} min`;
};

const renderTimePlanner = () => {
  const rows = Array.isArray(state.timePlan) ? state.timePlan : [];
  const totalWorkloadMinutes = rows.reduce((total, row) => total + getTimePlanRowMinutes(row), 0);
  const totalShiftMinutes = rows.reduce((total, row) => total + getTimePlanShiftMinutes(row), 0);
  const assignedEmployeeCount = rows.filter((row) => row.employeeId).length;
  const assignedEmployeeIds = new Set(rows.map((row) => row.employeeId).filter(Boolean));
  const nextEmployee = state.employees.find((employee) => !assignedEmployeeIds.has(employee.id));
  const employeeOptionsForRow = (row) => {
    const assignedElsewhere = new Set(rows
      .filter((otherRow) => otherRow.id !== row.id)
      .map((otherRow) => otherRow.employeeId)
      .filter(Boolean));
    return state.employees
      .filter((employee) => !assignedElsewhere.has(employee.id) || employee.id === row.employeeId)
      .map((employee) => `<option value="${escapeHtml(employee.id)}" ${employee.id === row.employeeId ? 'selected' : ''}>${escapeHtml(employee.name)}${employee.active ? '' : ' (Archived)'}</option>`)
      .join('');
  };
  const renderCountInput = (row, key, label, value) => `
    <div class="field">
      <label for="planner-${escapeHtml(row.id)}-${key}">${label}</label>
      <input class="planner-count-input" id="planner-${escapeHtml(row.id)}-${key}" type="number" min="0" step="1" inputmode="numeric" data-planner-row="${escapeHtml(row.id)}" data-planner-field="${key}" value="${escapeHtml(value ?? 0)}" />
    </div>
  `;

  return `
    <section class="section active">
      <div class="section-header">
        <div>
          <p class="eyebrow">Daily workload estimate</p>
          <h1>Time Planner</h1>
          <p class="muted">Estimate room cleaning time per employee using the standard times and additional bed setup minutes.</p>
        </div>
      </div>

      <div class="report-summary">
        <article class="surface metric"><div class="label">Assigned employees</div><div class="value" id="planner-employee-count">${assignedEmployeeCount}</div></article>
        <article class="surface metric"><div class="label">Room workload</div><div class="value" id="planner-total-workload">${formatDuration(totalWorkloadMinutes)}</div></article>
        <article class="surface metric"><div class="label">Total scheduled time</div><div class="value" id="planner-total-time">${formatDuration(totalShiftMinutes)}</div></article>
      </div>

      <div class="surface panel" style="margin-bottom:18px;">
        <h2>Room and service time standards</h2>
        <p class="fine-print" style="margin-bottom:0;">Departure rooms: Comfort 30 min · Superior 40 min · Suite 50 min.</p>
        <p class="fine-print" style="margin-bottom:0;">Stayovers: Regular 10 min · With linen change 20 min (room category does not affect stayover time).</p>
        <p class="fine-print" style="margin-bottom:0;">Additional time per room: Twin setup 10 min · Double setup 10 min · Extra bed 15 min · Baby bed 15 min.</p>
      </div>

      <div id="time-planner-people" class="profile-list">
        ${rows.length ? rows.map((row) => {
          const employee = getEmployee(row.employeeId);
          return `
            <article class="surface profile-card planner-person" data-planner-person="${escapeHtml(row.id)}">
              <div class="planner-person-heading">
                <div class="field planner-employee-field">
                  <label for="planner-employee-${escapeHtml(row.id)}">Employee</label>
                  <select id="planner-employee-${escapeHtml(row.id)}" data-planner-employee="${escapeHtml(row.id)}">
                    <option value="">Choose employee</option>
                    ${employeeOptionsForRow(row)}
                  </select>
                </div>
                <div class="field">
                  <label for="planner-start-${escapeHtml(row.id)}">Start time</label>
                  <input type="time" id="planner-start-${escapeHtml(row.id)}" data-planner-start="${escapeHtml(row.id)}" value="${escapeHtml(row.startTime ?? '08:00')}" />
                </div>
                <div class="planner-person-total">
                  <span class="label">Room workload</span>
                  <strong id="planner-person-total-${escapeHtml(row.id)}">${formatDuration(getTimePlanRowMinutes(row))}</strong>
                </div>
                <div class="planner-person-total">
                  <span class="label">Estimated finish</span>
                  <strong id="planner-finish-${escapeHtml(row.id)}">${getTimePlanFinishTime(row) || (getTimePlanRowMinutes(row) ? 'Set start time' : 'Add room counts')}</strong>
                  <span class="fine-print">Includes 30 min trolley setup + 30 min unpaid lunch</span>
                </div>
                <button type="button" class="btn secondary small planner-remove" data-remove-planner-row="${escapeHtml(row.id)}" aria-label="Remove ${escapeHtml(employee?.name || 'person')}">Remove</button>
              </div>

              <h3>Departures</h3>
              <div class="planner-counts">
                ${timePlannerRoomTypes.map((roomType) => renderCountInput(row, `departure${roomType.label}`, `${roomType.label} rooms`, row[`departure${roomType.label}`])).join('')}
              </div>

              <h3>Stayovers</h3>
              <div class="planner-counts">
                ${timePlannerStayoverTypes.map((stayoverType) => renderCountInput(row, stayoverType.key, `${stayoverType.label} (${stayoverType.minutes} min)`, row[stayoverType.key])).join('')}
              </div>

              <h3>Extra bed setup</h3>
              <div class="planner-counts">
                ${timePlannerExtras.map((extra) => renderCountInput(row, extra.key, `${extra.label} rooms (+${extra.minutes} min each)`, row[extra.key])).join('')}
              </div>
            </article>
          `;
        }).join('') : '<div class="surface panel">Add an employee to start estimating cleaning time.</div>'}
      </div>

      <div class="form-actions">
        <button type="button" class="btn primary" id="add-planner-person" ${nextEmployee ? '' : 'disabled'}>Add employee</button>
      </div>
      ${state.employees.length ? '' : '<p class="fine-print">Add employees on the Employees page before creating a time plan.</p>'}
    </section>
  `;
};

const renderDashboard = () => {
  const inspectionsForDate = state.inspections.filter((item) => item.date === state.workingDate);
  const avg = inspectionsForDate.length
    ? `${Math.round(inspectionsForDate.reduce((total, item) => total + item.percent, 0) / inspectionsForDate.length)}%`
    : '—';
  const roomsInspected = new Set(inspectionsForDate.map((inspection) => inspection.room)).size;

  return `
    <section class="section active">
      <p class="dashboard-brand">V&amp;HIS Supervising App</p>
      <p class="eyebrow">Quality overview</p>
      <div class="dashboard-header">
        <div>
          <div class="muted" style="margin-top:10px;">${formatDate(state.workingDate)}</div>
        </div>
        <button type="button" class="btn primary" data-go="inspections">Start inspection</button>
      </div>

      <div class="metric-grid">
        ${[
          ['Inspections', String(inspectionsForDate.length)],
          ['Average quality', avg],
          ['Failed items', String(inspectionsForDate.reduce((total, item) => total + item.failed, 0))],
          ['Rooms inspected', String(roomsInspected)],
        ].map(([label, value]) => `
          <article class="surface metric">
            <div class="label">${label}</div>
            <div class="value">${value}</div>
          </article>
        `).join('')}
      </div>

      <div class="surface panel">
        <h2>Quality records</h2>
        <p class="muted" style="margin:10px 0 0; line-height:1.6;">
          ${state.inspections.length} completed inspection${state.inspections.length === 1 ? '' : 's'} recorded across all dates. Open Room History to review results by room.
        </p>
      </div>
    </section>
  `;
};

const renderInspections = () => {
  const currentRoom = document.querySelector('#inspection-room')?.value || rooms[0].number;
  const currentTimeSpent = document.querySelector('#inspection-time-spent')?.value || '';
  const currentDate = document.querySelector('#inspection-date')?.value || state.workingDate;
  const currentStatus = document.querySelector('#inspection-status')?.value || '';
  const currentEmployeeId = document.querySelector('#inspection-assignee')?.value || '';
  const currentInspector = document.querySelector('#inspector-name')?.value || '';
  const roomTimeStandard = getRoomTimeStandard(currentRoom);
  const roomOptions = rooms.map((room) => `<option value="${room.number}" ${room.number === currentRoom ? 'selected' : ''}>${room.number}</option>`).join('');
  const assigneeOptions = state.employees.filter((employee) => employee.active).map((employee) => `
    <option value="${escapeHtml(employee.id)}" ${currentEmployeeId === employee.id ? 'selected' : ''}>${escapeHtml(employee.name)}</option>
  `).join('');

  return `
    <section class="section active">
      <div class="section-header">
        <div>
          <p class="eyebrow">Quality control</p>
          <h1>Room inspection</h1>
        </div>
      </div>

      <div class="score-bar">
        <div class="score-box">
          <div class="label">Points achieved / applicable</div>
          <div class="value" id="score-points">0 / 100</div>
        </div>
        <div class="score-box">
          <div class="label">Final percentage</div>
          <div class="value" id="score-percent">0%</div>
        </div>
        <div class="score-box">
          <div class="label">Failed items</div>
          <div class="value" id="score-fails">0</div>
        </div>
        <div class="score-box">
          <div class="label">Assessment</div>
          <div class="value" id="score-assessment">Unsatisfactory</div>
        </div>
      </div>

      <form id="inspection-form">
        <div class="surface panel" style="margin-bottom:18px;">
          <h2>01 / Inspection details</h2>
          <div class="field-grid" style="margin-top:18px;">
            <div class="field">
              <label for="inspection-room">Room</label>
              <select id="inspection-room">${roomOptions}</select>
            </div>
            <div class="field">
              <label>Room category and standard</label>
              <div id="room-time-standard" class="room-time-standard" aria-live="polite">
                ${roomTimeStandard ? `${roomTimeStandard.category} · ${roomTimeStandard.minutes} min standard` : 'No standard time set'}
              </div>
            </div>
            <div class="field">
              <label for="inspection-time-spent">Time spent in room (minutes)</label>
              <input id="inspection-time-spent" type="number" min="0" step="1" inputmode="numeric" value="${escapeHtml(currentTimeSpent)}" placeholder="Enter actual minutes" />
              <small id="room-time-variance" class="fine-print" aria-live="polite">Enter time spent to compare with the room standard.</small>
            </div>
            <div class="field">
              <label for="inspection-date">Inspection date</label>
              <input id="inspection-date" type="date" value="${currentDate || state.workingDate}" />
            </div>
            <div class="field">
              <label for="inspection-status">Room status</label>
              <select id="inspection-status" required>
                <option value="" ${currentStatus ? '' : 'selected'}>Select room status</option>
                <option value="Departure" ${currentStatus === 'Departure' ? 'selected' : ''}>Departure</option>
                <option value="Stayover" ${currentStatus === 'Stayover' ? 'selected' : ''}>Stayover</option>
                <option value="No Service" ${currentStatus === 'No Service' ? 'selected' : ''}>No Service</option>
              </select>
            </div>
            <div class="field">
              <label for="inspection-assignee">Housekeeper inspected</label>
              <select id="inspection-assignee" required>
                <option value="">Select housekeeper</option>
                ${assigneeOptions}
              </select>
            </div>
            <div class="field">
              <label for="inspector-name">Inspector name</label>
              <select id="inspector-name" required>
                <option value="">Select supervisor</option>
                ${state.supervisors.map((name) => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`).join('')}
              </select>
            </div>
          </div>
        </div>

        <div id="checklist-standard" class="surface panel" style="margin-bottom:18px;">
          <div style="display:flex; flex-wrap:wrap; justify-content:space-between; gap:12px; align-items:center; margin-bottom:12px;">
            <h2>02 / Official cleaning standard</h2>
            <span class="tag">${state.version}</span>
          </div>

          <p class="muted" style="margin:0 0 14px; line-height:1.6;">Answer every item. PASS earns all points; FAIL earns zero; NOT APPLICABLE removes the item from the possible score.</p>

          <div class="section-tabs">
            ${state.sections.map((section, index) => `
              <button type="button" class="tab-btn ${index === state.activeSection ? 'active' : ''}" data-section-index="${index}">
                ${index + 1}. ${section.name}
              </button>
            `).join('')}
          </div>

          <div id="checklist-panels">
            ${state.sections.map((section, sectionIndex) => `
              <div class="checklist-section ${sectionIndex === state.activeSection ? '' : 'hidden'}" data-section-panel="${sectionIndex}">
                <h3>${sectionIndex + 1}. ${section.name}</h3>
                <div class="fine-print" style="margin:8px 0 10px;">${getSectionTotal(section)} points · ${section.items.length} items</div>
                ${section.items.map((item, itemIndex) => `
                  <div class="inspect-item" data-item-id="${item.id}">
                    <div class="inspect-top">
                      <strong>${itemIndex + 1}. ${item.label}</strong>
                      <span class="tag" style="padding:4px 8px; text-transform:none; letter-spacing:0; font-size:0.72rem;">${item.points} pts</span>
                    </div>
                    <div class="choice-grid">
                      ${['pass', 'fail', 'na'].map((value) => `
                        <label class="choice ${value}">
                          <input type="radio" name="result-${item.id}" value="${value}" data-item-id="${item.id}" />
                          <span class="choice-symbol">${value === 'pass' ? '✓' : value === 'fail' ? '×' : 'N/A'}</span>
                        </label>
                      `).join('')}
                    </div>
                    <div class="failure-box hidden">
                      <strong>Correction needed · failed item</strong>
                      <div class="failure-field">
                        <label class="field" for="issue-${item.id}"><span>Problem description</span></label>
                        <textarea id="issue-${item.id}" class="issue-field" placeholder="Describe what needs attention"></textarea>
                      </div>
                      <div class="failure-field">
                        <label class="field" for="responsibility-${item.id}"><span>Correction responsibility</span></label>
                        <select id="responsibility-${item.id}" class="responsibility-field">
                          <option value="">Select responsibility</option>
                          <option value="Housekeeper">Housekeeper</option>
                          <option value="Supervisor">Supervisor</option>
                          <option value="Maintenance">Maintenance</option>
                        </select>
                      </div>
                      <div class="failure-field">
                        <label class="field" for="correction-action-${item.id}"><span>Correction action</span></label>
                        <select id="correction-action-${item.id}" class="correction-action-field">
                          <option value="">Select correction action</option>
                          <option value="Corrected immediately">Corrected immediately</option>
                          <option value="Sent back">Sent back</option>
                        </select>
                      </div>
                      <div class="failure-field">
                        <label class="btn small secondary file-button failure-photo-button">
                          <span class="photo-upload-label">Take or attach photo</span>
                          <input id="failure-photo-${item.id}" type="file" accept="image/*" capture="environment" data-failure-photo="${item.id}" hidden />
                        </label>
                        <div id="failure-photo-preview-${item.id}" class="failure-photo-preview" aria-live="polite"></div>
                      </div>
                    </div>
                  </div>
                `).join('')}
              </div>
            `).join('')}
          </div>

          <div class="form-actions">
            <button type="button" class="btn secondary" id="previous-section">← Previous section</button>
            <button type="button" class="btn secondary" id="next-section">Next section →</button>
          </div>
        </div>

        <div class="surface panel" style="margin-bottom:18px;">
          <h2>03 / Feedback and development</h2>
          <div class="field" style="margin-top:14px;">
            <label for="positive-feedback">Positive feedback and good performance</label>
            <textarea id="positive-feedback" placeholder="What went well?"></textarea>
          </div>
          <div class="field" style="margin-top:12px;">
            <label for="development-feedback">Coaching and development notes</label>
            <textarea id="development-feedback" placeholder="What should improve?"></textarea>
          </div>
        </div>

        <div class="form-actions">
          <button type="submit" class="btn primary">Complete inspection</button>
        </div>
      </form>
    </section>
  `;
};

const renderEmployees = () => {
  const metrics = state.employees.map((employee) => {
    const records = state.inspections.filter((inspection) => inspection.employeeId === employee.id);
    const avg = records.length ? Math.round(records.reduce((sum, item) => sum + item.percent, 0) / records.length) : 0;
    const failures = records.reduce((sum, item) => sum + item.failed, 0);
    const album = [...getEmployeeAlbum(employee)].sort((left, right) =>
      String(right.uploadedAt || right.date || '').localeCompare(String(left.uploadedAt || left.date || ''))
    ).slice(0, 5);
    return { employee, records, avg, failures, album };
  });

  return `
    <section class="section active">
      <div class="section-header">
        <div>
          <p class="eyebrow">The team</p>
          <h1>Employee profiles</h1>
        </div>
      </div>

      <form id="employee-form" class="surface panel employee-form">
        <h2>Add employee</h2>
        <div class="field-grid" style="margin-top:14px;">
          <div class="field">
            <label for="new-employee-name">Employee name</label>
            <input id="new-employee-name" name="name" type="text" autocomplete="name" required />
          </div>
          <div class="field">
            <label for="new-employee-start-date">Starting date</label>
            <input id="new-employee-start-date" name="startDate" type="date" value="${todayISO()}" required />
          </div>
          <div class="field">
            <label for="new-employee-contract-type">Contract type</label>
            <select id="new-employee-contract-type" name="contractType" required>
              <option value="">Select contract type</option>
              <option value="Permanent">Permanent</option>
              <option value="Fixed-term">Fixed-term</option>
              <option value="On-call">On-call</option>
            </select>
          </div>
        </div>
        <div class="form-actions">
          <button type="submit" class="btn primary">Add employee</button>
        </div>
      </form>

      <div class="profile-list">
        ${metrics.map(({ employee, records, avg, failures, album }) => `
          <article class="surface profile-card">
            <div class="employee-row">
              <div>
                <h3>${escapeHtml(employee.name)}</h3>
                <div class="muted">Started ${formatDate(employee.startDate)} · ${employee.contractType || 'Contract type not set'} · ${employee.active ? 'Active' : 'Inactive'}</div>
              </div>
              <span class="tag">${records.length} inspections</span>
            </div>

            <div class="metric-row">
              <div class="surface metric">
                <div class="label">Average score</div>
                <div class="value">${avg}%</div>
              </div>
              <div class="surface metric">
                <div class="label">Failed items</div>
                <div class="value">${failures}</div>
              </div>
              <div class="surface metric">
                <div class="label">Evidence photos</div>
                <div class="value">${album.length}</div>
              </div>
            </div>

            <div class="album-panel">
              <div class="album-controls">
                <label class="btn small secondary file-button">
                  <span class="photo-upload-label">Upload photo</span>
                  <input type="file" accept="image/*" data-upload-employee="${employee.id}" hidden />
                </label>
                <button type="button" class="btn small secondary archive-employee" data-employee-id="${employee.id}">
                  ${employee.active ? 'Archive' : 'Restore'}
                </button>
                <button type="button" class="btn small danger delete-employee" data-employee-id="${employee.id}">
                  Delete
                </button>
                ${employee.albumFolderId ? `<a class="btn small secondary" href="https://drive.google.com/drive/folders/${encodeURIComponent(employee.albumFolderId)}" target="_blank" rel="noopener noreferrer">Open Google Drive folder</a>` : ''}
              </div>

              <div class="album-grid">
                ${album.length ? album.map((photo) => {
                  const driveUrl = photo.driveUrl || (photo.googleId ? `https://drive.google.com/uc?export=view&id=${encodeURIComponent(photo.googleId)}` : '');
                  const previewUrl = driveUrl || photo.url;
                  return `
                    <div class="photo-card">
                      ${driveUrl
                        ? `<a class="photo-preview-link" href="${escapeHtml(driveUrl)}" target="_blank" rel="noopener noreferrer" aria-label="Open ${escapeHtml(photo.name)} in Google Drive"><img src="${escapeHtml(previewUrl)}" alt="${escapeHtml(photo.name)}" /></a>`
                        : `<img src="${escapeHtml(previewUrl)}" alt="${escapeHtml(photo.name)}" />`}
                      <div class="photo-meta">
                        <span>${escapeHtml(photo.name)}</span>
                        ${photo.category ? `<small>${escapeHtml(photo.category)}${photo.issue ? ` · ${escapeHtml(photo.issue)}` : ''}</small>` : ''}
                        <small>${photo.room ? `Room ${escapeHtml(photo.room)} · ` : ''}${photo.date ? formatDate(photo.date) : photo.uploadedAt ? formatDate(photo.uploadedAt.slice(0, 10)) : 'Stored'}</small>
                        ${driveUrl ? `<a class="photo-drive-link" href="${escapeHtml(driveUrl)}" target="_blank" rel="noopener noreferrer">View in Google Drive</a>` : ''}
                      </div>
                    </div>
                  `;
                }).join('') : '<div class="fine-print">No photo album yet for this employee.</div>'}
              </div>
            </div>
          </article>
        `).join('')}
      </div>
    </section>
  `;
};

const renderHistory = () => {
  const selectedRoom = document.querySelector('#history-room')?.value || selectedHistoryRoom;
  const selectedEmployee = document.querySelector('#history-employee')?.value ?? selectedHistoryEmployee;
  selectedHistoryRoom = selectedRoom;
  selectedHistoryEmployee = selectedEmployee;
  const filteredInspections = state.inspections
    .filter((inspection) => (
      (!selectedRoom || inspection.room === selectedRoom)
      && (!selectedEmployee || inspection.employeeId === selectedEmployee)
    ))
    .sort((left, right) => String(right.date).localeCompare(String(left.date)));

  return `
    <section class="section active">
      <div class="section-header">
        <div>
          <p class="eyebrow">Quality records</p>
          <h1>Inspection history</h1>
        </div>
      </div>

      <div class="field-grid" style="max-width: 600px; margin-bottom: 18px;">
        <div class="field">
          <label for="history-room">Filter by room</label>
          <select id="history-room">
            <option value="" ${selectedRoom ? '' : 'selected'}>All rooms</option>
            ${rooms.map((room) => `<option value="${room.number}" ${room.number === selectedRoom ? 'selected' : ''}>Room ${room.number}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label for="history-employee">Filter by employee</label>
          <select id="history-employee">
            <option value="" ${selectedEmployee ? '' : 'selected'}>All employees</option>
            ${state.employees.map((employee) => `<option value="${escapeHtml(employee.id)}" ${employee.id === selectedEmployee ? 'selected' : ''}>${escapeHtml(employee.name)}${employee.active ? '' : ' (Archived)'}</option>`).join('')}
          </select>
        </div>
      </div>

      <div class="history-list">
        ${filteredInspections.length ? filteredInspections.map((inspection) => {
          const timing = getInspectionTiming(inspection);
          return `
          <article class="surface history-card">
            <div style="display:flex; justify-content:space-between; gap:12px; flex-wrap:wrap; align-items: center; margin-bottom:10px;">
              <h3>${formatDate(inspection.date)}</h3>
              <span class="tag">${inspection.percent}%</span>
            </div>
            <div class="muted">Room status: ${inspection.status || 'Not specified'} · Inspector: ${inspection.inspector} · Housekeeper: ${escapeHtml(getEmployee(inspection.employeeId)?.name || 'Unknown')}</div>
            <div class="fine-print" style="margin-top:8px;">Failed items: ${inspection.failed} · Strengths: ${inspection.positive || 'None recorded'}</div>
            <div style="display:flex; flex-wrap:wrap; align-items:flex-end; gap:10px; margin-top:12px;">
              <div class="field" style="width:160px;">
                <label for="inspection-time-${escapeHtml(inspection.id)}">Time spent (minutes)</label>
                <input id="inspection-time-${escapeHtml(inspection.id)}" type="number" min="0" step="1" inputmode="numeric" data-inspection-time="${escapeHtml(inspection.id)}" value="${escapeHtml(inspection.timeSpentMinutes ?? '')}" placeholder="Not recorded" />
              </div>
              <button type="button" class="btn secondary small" data-save-inspection-time="${escapeHtml(inspection.id)}">Save time</button>
              <span id="inspection-time-status-${escapeHtml(inspection.id)}" class="fine-print" aria-live="polite"></span>
              <span class="fine-print">${timing ? `Standard: ${timing.standardMinutes} min (${escapeHtml(timing.category)})` : `${escapeHtml(inspection.roomCategory || getRoomTimeStandard(inspection.room)?.category || 'Room')} standard: ${Number(inspection.standardTimeMinutes) || getRoomTimeStandard(inspection.room)?.minutes || '—'} min`}</span>
            </div>
            <div id="room-time-record-${escapeHtml(inspection.id)}" class="fine-print room-time-record" style="margin-top:6px;">${timing ? `${timing.actualMinutes} min actual · ${formatTimeVariance(timing.actualMinutes, timing.standardMinutes)}` : 'Time not recorded'}</div>
            ${inspection.results?.length ? `
              <details class="record-details">
                <summary>Checklist results · ${inspection.version || 'Standard'}</summary>
                <div class="record-result-list">
                  ${inspection.results.map((result) => `
                    <div class="record-result ${result.value}">
                      <strong>${result.label}</strong>
                      <span>${result.category || ''} · ${result.value.toUpperCase()} · ${result.points} pts</span>
                      ${result.correction ? `<small>${result.correction.description || 'No description'} · ${result.correction.responsibility || 'No responsibility selected'}</small>` : ''}
                    </div>
                  `).join('')}
                </div>
              </details>
            ` : ''}
          </article>
        `;
        }).join('') : '<div class="surface panel">No inspection history matches the selected filters.</div>'}
      </div>
    </section>
  `;
};

const renderReports = () => {
  const selectedEmployeeId = document.querySelector('#report-employee')?.value || state.employees[0]?.id || '';
  const selectedStartDate = document.querySelector('#report-start')?.value || sixMonthsAgoISO();
  const selectedEndDate = document.querySelector('#report-end')?.value || todayISO();
  const employeeOptions = state.employees.map((employee) => `<option value="${escapeHtml(employee.id)}" ${employee.id === selectedEmployeeId ? 'selected' : ''}>${escapeHtml(employee.name)}${employee.active ? '' : ' (Archived)'}</option>`).join('');
  const reportIsCurrent = generatedReport
    && generatedReport.employeeId === selectedEmployeeId
    && generatedReport.startDate === selectedStartDate
    && generatedReport.endDate === selectedEndDate;
  const employee = reportIsCurrent ? state.employees.find((current) => current.id === generatedReport.employeeId) : null;
  const records = reportIsCurrent ? generatedReport.records : [];
  const average = records.length
    ? Math.round(records.reduce((sum, inspection) => sum + (Number(inspection.percent) || 0), 0) / records.length)
    : 0;
  const failedItems = records.reduce((sum, inspection) => sum + (Number(inspection.failed) || 0), 0);
  const timedRecords = records.map(getInspectionTiming).filter(Boolean);
  const timeOverStandard = timedRecords.reduce((sum, timing) => sum + Math.max(0, timing.varianceMinutes), 0);
  const timeUnderStandard = timedRecords.reduce((sum, timing) => sum + Math.max(0, -timing.varianceMinutes), 0);

  return `
    <section class="section active">
      <div class="section-header">
        <div>
          <p class="eyebrow">Factual insights</p>
          <h1>Reports</h1>
        </div>
      </div>

      <div class="surface panel report-controls" style="margin-bottom:18px;">
        <div class="field-grid">
          <div class="field">
            <label for="report-employee">Employee</label>
            <select id="report-employee" required>
              ${employeeOptions || '<option value="">No employees available</option>'}
            </select>
          </div>
          <div class="field">
            <label for="report-start">From</label>
            <input id="report-start" type="date" value="${escapeHtml(selectedStartDate)}" required />
          </div>
          <div class="field">
            <label for="report-end">To</label>
            <input id="report-end" type="date" value="${escapeHtml(selectedEndDate)}" required />
          </div>
        </div>
        <div class="form-actions">
          <button type="button" class="btn primary" id="generate-report">Generate report</button>
          <button type="button" class="btn secondary" id="export-report">Print / Save as PDF</button>
        </div>
        <p class="fine-print">Choose any date range, including the last six months. In the print dialog, select “Save as PDF” to download a PDF.</p>
      </div>

      <div class="report-print">
        ${reportIsCurrent ? `
          <header class="report-heading">
            <p class="eyebrow">Employee performance report</p>
            <h2>${escapeHtml(employee?.name || 'Employee')}</h2>
            <p>${formatDate(generatedReport.startDate)} – ${formatDate(generatedReport.endDate)}</p>
          </header>
          <div class="report-summary">
            <article class="surface metric"><div class="label">Inspections</div><div class="value">${records.length}</div></article>
            <article class="surface metric"><div class="label">Average score</div><div class="value">${records.length ? `${average}%` : '—'}</div></article>
            <article class="surface metric"><div class="label">Failed items</div><div class="value">${failedItems}</div></article>
            <article class="surface metric"><div class="label">Time over standard</div><div class="value">${timeOverStandard} min</div></article>
            <article class="surface metric"><div class="label">Time under standard</div><div class="value">${timeUnderStandard} min</div></article>
          </div>
          <div class="report-list">
            ${records.length ? records.map((inspection) => {
              const results = Array.isArray(inspection.results) ? inspection.results : [];
              const corrections = Array.isArray(inspection.corrections) ? inspection.corrections : [];
              const timing = getInspectionTiming(inspection);
              return `
                <article class="surface report-card">
                  <div class="report-card-heading">
                    <div>
                      <h3>Room ${escapeHtml(inspection.room)}</h3>
                      <div class="fine-print">${formatDate(inspection.date)} · ${escapeHtml(inspection.status || 'Status not specified')}</div>
                    </div>
                    <span class="tag">${Number(inspection.percent) || 0}%</span>
                  </div>
                  <p class="fine-print">Inspector: ${escapeHtml(inspection.inspector || 'Not specified')} · ${Number(inspection.failed) || 0} failed items · Score: ${Number(inspection.scored) || 0} / ${Number(inspection.possible) || 0}</p>
                  <p class="fine-print room-time-record">${timing ? `Time: ${timing.actualMinutes} min actual / ${timing.standardMinutes} min standard (${escapeHtml(timing.category)}) · ${formatTimeVariance(timing.actualMinutes, timing.standardMinutes)}` : 'Time not recorded'}</p>
                  ${inspection.positive ? `<p><strong>Positive feedback:</strong> ${escapeHtml(inspection.positive)}</p>` : ''}
                  ${inspection.development ? `<p><strong>Development:</strong> ${escapeHtml(inspection.development)}</p>` : ''}
                  ${results.length ? `
                    <details class="record-details">
                      <summary>Checklist results</summary>
                      <div class="record-result-list">
                        ${results.map((result) => `
                          <div class="record-result ${escapeHtml(result.value)}">
                            <strong>${escapeHtml(result.label)}</strong>
                            <span>${escapeHtml(result.category || '')} · ${escapeHtml(String(result.value || '').toUpperCase())} · ${Number(result.points) || 0} pts</span>
                            ${result.correction?.description ? `<small>${escapeHtml(result.correction.description)}${result.correction.responsibility ? ` · ${escapeHtml(result.correction.responsibility)}` : ''}</small>` : ''}
                          </div>
                        `).join('')}
                      </div>
                    </details>
                  ` : ''}
                  ${corrections.length ? `<p class="fine-print">Corrections recorded: ${corrections.length}</p>` : ''}
                </article>
              `;
            }).join('') : '<div class="surface panel">No inspection data for this employee in the selected date range.</div>'}
          </div>
        ` : '<div class="surface panel report-empty">Choose an employee and date range, then select “Generate report”.</div>'}
      </div>
    </section>
  `;
};

const renderSettings = () => {
  const totalMasterPoints = state.sections.reduce((sum, section) => sum + getSectionTotal(section), 0);
  return `
    <section class="section active">
      <div class="section-header">
        <div>
          <p class="eyebrow">Workspace configuration</p>
          <h1>Settings</h1>
        </div>
      </div>

      <div class="surface panel" style="margin-bottom:18px;">
        <h2>Supervisors</h2>
        <p class="fine-print" style="margin:8px 0 12px;">Edit the names available in the inspection supervisor list. Enter one name per line.</p>
        <form id="supervisors-form">
          <div class="field">
            <label for="supervisors-list">Supervisor names</label>
            <textarea id="supervisors-list" rows="5" required>${escapeHtml(state.supervisors.join('\n'))}</textarea>
          </div>
          <div id="supervisors-error" class="fine-print" role="alert" aria-live="polite"></div>
          <div class="form-actions">
            <button type="submit" class="btn primary">Save supervisors</button>
          </div>
        </form>
      </div>

      <div class="surface panel" style="margin-bottom:18px;">
        <h2>Master inspection standard</h2>
        <div class="tag" style="margin:12px 0 10px;">${state.version}</div>
        <div class="fine-print">Every completed inspection keeps a snapshot of its checklist version and item allocations. Historical records remain unchanged.</div>
        <div style="margin-top:16px; display:grid; gap:12px;">
          ${state.sections.map((section, index) => `
            <div class="surface metric" style="padding:12px 14px;">
              <div style="display:flex; justify-content:space-between; gap:10px; align-items:center;">
                <strong>${index + 1}. ${section.name}</strong>
                <span class="tag" style="padding:4px 8px; font-size:0.7rem; letter-spacing:0;">${getSectionTotal(section)} pts</span>
              </div>
            </div>
          `).join('')}
        </div>
        <div class="fine-print" style="margin-top:12px;">Total master score: ${totalMasterPoints} points</div>
      </div>

      <div class="surface panel" style="margin-bottom:18px;">
        <h2>Room time standards</h2>
        <p class="fine-print" style="margin:8px 0 12px;">Time comparisons use these standard minutes for each room category.</p>
        <div class="metric-row">
          ${['Comfort', 'Superior', 'Suite'].map((category) => {
            const count = rooms.filter((room) => room.category === category).length;
            const minutes = standardRoomTimes[category];
            return `<div class="surface metric"><div class="label">${category} · ${count} rooms</div><div class="value">${minutes} min</div></div>`;
          }).join('')}
        </div>
      </div>

      <div class="surface panel">
        <h2>Draft a future version</h2>
        <div style="margin-top:14px; display:grid; gap:12px;">
          ${state.draftSections.map((section, sectionIndex) => `
            <div class="surface" style="padding:12px;">
              <strong>${sectionIndex + 1}. ${section.name}</strong>
              ${section.items.map((item, itemIndex) => `
                <div style="display:grid; grid-template-columns:1fr 90px; gap:8px; align-items:center; margin-top:10px;">
                  <input type="text" value="${item.label}" data-draft-label="${sectionIndex}-${itemIndex}" />
                  <input type="number" min="1" max="20" value="${item.points}" data-draft-points="${sectionIndex}-${itemIndex}" />
                </div>
              `).join('')}
            </div>
          `).join('')}
        </div>
        <div class="form-actions" style="margin-top:16px;">
          <button type="button" class="btn primary" id="publish-version">Publish new version</button>
          <button type="button" class="btn secondary" id="reset-draft">Reset draft</button>
        </div>
      </div>
    </section>
  `;
};

const attachEventHandlers = () => {
  document.addEventListener('input', (event) => {
    const target = event.target;
    if (target.id === 'inspection-date') {
      state.workingDate = target.value || todayISO();
      saveState();
      return;
    }

    if (target.matches('[data-inspection-time]')) {
      const inspectionId = target.dataset.inspectionTime;
      const inspection = state.inspections.find((item) => item.id === inspectionId);
      if (!inspection) return;

      const value = target.value;
      if (value !== '' && (!Number.isInteger(Number(value)) || Number(value) < 0)) return;

      const preview = value === ''
        ? null
        : getInspectionTiming({ ...inspection, timeSpentMinutes: Number(value) });
      const varianceElement = document.getElementById(`room-time-record-${inspectionId}`);
      if (varianceElement) {
        varianceElement.textContent = preview
          ? `${preview.actualMinutes} min actual · ${formatTimeVariance(preview.actualMinutes, preview.standardMinutes)}`
          : 'Time not recorded';
      }

      const saveButton = document.querySelector(`[data-save-inspection-time="${inspectionId}"]`);
      if (saveButton) saveButton.textContent = 'Save time';
      const statusElement = document.getElementById(`inspection-time-status-${inspectionId}`);
      if (statusElement) statusElement.textContent = '';
    }
  });

  document.addEventListener('change', async (event) => {
    const target = event.target;

    if (target.matches('[data-planner-employee]')) {
      const row = state.timePlan.find((item) => item.id === target.dataset.plannerEmployee);
      if (row) {
        row.employeeId = target.value;
        saveState();
        renderNavigation();
      }
      return;
    }

    if (target.id === 'inspection-room') {
      updateRoomTimePreview();
    }

    if (target.id === 'history-room' || target.id === 'history-employee') {
      if (target.id === 'history-room') selectedHistoryRoom = target.value;
      if (target.id === 'history-employee') selectedHistoryEmployee = target.value;
      renderNavigation();
      return;
    }

    if (target.matches('input[type="radio"]')) {
      const itemId = target.dataset.itemId;
      const itemBox = document.querySelector(`[data-item-id="${itemId}"] .failure-box`);
      if (itemBox) {
        itemBox.classList.toggle('hidden', target.value !== 'fail');
      }
      updateInspectionScore();
    }

    if (target.matches('input[type="file"][data-failure-photo]')) {
      const file = target.files?.[0];
      if (!file) return;

      const itemId = target.dataset.failurePhoto;
      const section = state.sections.find((currentSection) => currentSection.items.some((item) => item.id === itemId));
      const item = section?.items.find((currentItem) => currentItem.id === itemId);
      const date = document.getElementById('inspection-date')?.value || state.workingDate;
      const room = document.getElementById('inspection-room')?.value || rooms[0].number;
      const employeeId = document.getElementById('inspection-assignee')?.value;
      const employee = getEmployee(employeeId);
      if (!section || !item || !employee) return;

      const description = document.getElementById(`issue-${itemId}`)?.value || '';
      const responsibility = document.getElementById(`responsibility-${itemId}`)?.value || '';
      setPhotoUploadState(target, true, 'Adding photo...');
      const preview = document.getElementById(`failure-photo-preview-${itemId}`);
      if (preview) {
        preview.replaceChildren();
        const loading = document.createElement('span');
        loading.className = 'photo-upload-status';
        loading.textContent = 'Uploading photo...';
        preview.append(loading);
      }
      const reader = new FileReader();

      reader.onload = async () => {
        let compressedPhoto;
        try {
          compressedPhoto = await compressPhoto(file);
        } catch (error) {
          console.error('Could not process inspection photo.', error);
          setPhotoUploadState(target, false, 'Take or attach photo');
          if (preview) preview.textContent = 'Photo could not be opened.';
          window.alert(error.message || 'Could not process the selected photo.');
          return;
        }

        const categorySlug = section.name.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '');
        let photo = {
          id: crypto.randomUUID(),
          name: `Room-${room}_${date}_${categorySlug}_${file.name}`,
          uploadedAt: new Date().toISOString(),
          url: compressedPhoto.dataUrl,
          category: section.name,
          issue: item.label,
          itemId,
          description,
          responsibility,
          date,
          room,
          employeeId,
        };
        let uploadNote = `Saved to ${employee.name}'s profile album on this device.`;

        if (googleScriptConfig.enabled && await syncEmployeeToGoogle(employee)) {
          try {
            const result = await uploadEmployeePhoto({
              photoId: photo.id,
              employeeId,
              employeeName: employee.name,
              fileName: photo.name,
              mimeType: compressedPhoto.mimeType,
              fileData: compressedPhoto.fileData,
              metadata: {
                category: photo.category,
                issue: photo.issue,
                itemId: photo.itemId,
                description: photo.description,
                responsibility: photo.responsibility,
                date: photo.date,
                room: photo.room,
                employeeId: photo.employeeId,
              },
            });
            if (!result?.ok || !result.url) throw new Error(result?.message || 'Google Drive upload failed.');
            photo = { ...photo, driveUrl: result.url, storedInGoogle: true, googleId: result.fileId };
            uploadNote = `Saved to ${employee.name}'s profile album on this device and Google Drive.`;
            clearGoogleSyncError();
          } catch (error) {
            reportGoogleSyncError('Photo upload failed', error);
          }
        }

        state.employees = state.employees.map((currentEmployee) => currentEmployee.id === employeeId
          ? normalizeEmployee({ ...currentEmployee, photos: [...getEmployeeAlbum(currentEmployee), photo] })
          : currentEmployee);
        saveState();
        await syncEmployeeToGoogle(getEmployee(employeeId));

        setPhotoUploadState(target, false, 'Take or attach photo');
        if (preview) {
          preview.replaceChildren();
          const image = document.createElement('img');
          image.src = photo.url;
          image.alt = `Evidence for Room ${room}, ${item.label}`;
          const note = document.createElement('span');
          note.textContent = uploadNote;
          preview.append(image, note);
        }
        target.value = '';
      };

      reader.readAsDataURL(file);
    }

    if (target.matches('input[type="file"][data-upload-employee]')) {
      const file = target.files?.[0];
      if (!file) return;

      const employeeId = target.dataset.uploadEmployee;
      const employee = getEmployee(employeeId);
      setPhotoUploadState(target, true, 'Adding photo...');
      const reader = new FileReader();

      reader.onload = async () => {
        let compressedPhoto;
        try {
          compressedPhoto = await compressPhoto(file);
        } catch (error) {
          console.error('Could not process employee photo.', error);
          setPhotoUploadState(target, false, 'Upload photo');
          window.alert(error.message || 'Could not process the selected photo.');
          return;
        }

        let photo = {
          id: crypto.randomUUID(),
          name: file.name,
          uploadedAt: new Date().toISOString(),
          url: compressedPhoto.dataUrl,
        };
        if (googleScriptConfig.enabled && employee && await syncEmployeeToGoogle(employee)) {
          try {
            const result = await uploadEmployeePhoto({
              photoId: photo.id,
              employeeId,
              employeeName: employee.name,
              fileName: file.name,
              mimeType: compressedPhoto.mimeType,
              fileData: compressedPhoto.fileData,
              metadata: { employeeId, category: 'Employee profile', date: todayISO() },
            });
            if (!result?.ok || !result.url) throw new Error(result?.message || 'Google Drive upload failed.');
            photo = { ...photo, driveUrl: result.url, storedInGoogle: true, googleId: result.fileId };
            clearGoogleSyncError();
          } catch (error) {
            reportGoogleSyncError('Photo upload failed', error);
          }
        }

        state.employees = state.employees.map((current) => {
          if (current.id !== employeeId) return current;
          const nextEmployee = normalizeEmployee({
            ...current,
            photos: [...getEmployeeAlbum(current), photo],
          });
          return nextEmployee;
        });

        saveState();
        await syncEmployeeToGoogle(getEmployee(employeeId));
        renderNavigation();
      };

      reader.readAsDataURL(file);
    }
  });

  document.addEventListener('click', async (event) => {
    const target = event.target;

    if (target.closest('[data-back]')) {
      state.currentView = viewHistory.pop() || 'dashboard';
      saveState();
      renderNavigation();
      return;
    }

    if (target.closest('#add-planner-person')) {
      const assignedIds = new Set(state.timePlan.map((row) => row.employeeId).filter(Boolean));
      const employee = state.employees.find((current) => !assignedIds.has(current.id));
      if (!employee) return;
      const row = createTimePlanRow();
      row.employeeId = employee.id;
      state.timePlan.push(row);
      saveState();
      renderNavigation();
      return;
    }

    const removePlannerRow = target.closest('[data-remove-planner-row]');
    if (removePlannerRow) {
      state.timePlan = state.timePlan.filter((row) => row.id !== removePlannerRow.dataset.removePlannerRow);
      saveState();
      renderNavigation();
      return;
    }

    if (target.matches('[data-go]')) {
      if (state.currentView !== target.dataset.go) viewHistory.push(state.currentView);
      state.currentView = target.dataset.go;
      saveState();
      renderNavigation();
      return;
    }

    if (target.matches('.room-history')) {
      const roomNumber = target.dataset.room;
      selectedHistoryRoom = roomNumber;
      state.currentView = 'history';
      saveState();
      renderNavigation();
    }

    if (target.matches('.tab-btn')) {
      setActiveSection(Number(target.dataset.sectionIndex));
    }

    if (target.id === 'next-section') {
      setActiveSection(state.activeSection + 1);
    }

    if (target.id === 'previous-section') {
      setActiveSection(state.activeSection - 1);
    }

    if (target.matches('[data-save-inspection-time]')) {
      const inspectionId = target.dataset.saveInspectionTime;
      const timeInput = document.getElementById(`inspection-time-${inspectionId}`);
      const value = timeInput?.value ?? '';
      if (value !== '' && (!Number.isInteger(Number(value)) || Number(value) < 0)) {
        window.alert('Enter time spent as a whole number of minutes (0 or more).');
        return;
      }

      const inspection = state.inspections.find((item) => item.id === inspectionId);
      if (!inspection) {
        window.alert('Could not find this inspection. Refresh the page and try again.');
        return;
      }

      inspection.timeSpentMinutes = value === '' ? '' : Number(value);
      saveState();
      syncInspectionToGoogle(inspection);

      const timing = getInspectionTiming(inspection);
      const varianceElement = document.getElementById(`room-time-record-${inspectionId}`);
      if (varianceElement) {
        varianceElement.textContent = timing
          ? `${timing.actualMinutes} min actual · ${formatTimeVariance(timing.actualMinutes, timing.standardMinutes)}`
          : 'Time not recorded';
      }
      const statusElement = document.getElementById(`inspection-time-status-${inspectionId}`);
      if (statusElement) statusElement.textContent = 'Time saved';
      target.textContent = 'Saved';
      return;
    }

    if (target.id === 'publish-version') {
      const nextSections = state.draftSections.map((section) => ({
        ...section,
        items: section.items.map((item) => ({ ...item }))
      }));
      state.sections = nextSections;
      state.version = `HVN-100-v${Math.floor(Math.random() * 1000) + 1}`;
      saveState();
      renderNavigation();
    }

    if (target.id === 'reset-draft') {
      state.draftSections = JSON.parse(JSON.stringify(baseSections));
      saveState();
      renderNavigation();
    }

    if (target.closest('#generate-report, #export-report')) {
      const shouldPrint = Boolean(target.closest('#export-report'));
      const employeeId = document.getElementById('report-employee')?.value;
      const start = document.getElementById('report-start')?.value;
      const end = document.getElementById('report-end')?.value;
      if (!employeeId || !start || !end || start > end) {
        window.alert('Choose an employee and a valid date range (From must be on or before To).');
        return;
      }

      generatedReport = {
        employeeId,
        startDate: start,
        endDate: end,
        records: state.inspections
          .filter((inspection) => inspection.employeeId === employeeId && inspection.date >= start && inspection.date <= end)
          .sort((left, right) => String(right.date).localeCompare(String(left.date))),
      };
      renderNavigation();
      if (shouldPrint) {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => window.print());
        });
      }
      return;
    }

    if (target.classList.contains('archive-employee')) {
      const employeeId = target.dataset.employeeId;
      const employee = getEmployee(employeeId);
      if (!employee) return;

      const nextState = {
        ...employee,
        active: !employee.active,
        status: employee.active ? 'inactive' : 'active',
        isArchived: employee.active,
      };

      state.employees = state.employees.map((current) => current.id === employeeId ? normalizeEmployee(nextState) : current);
      if (googleScriptConfig.enabled) {
        try {
          const employeeResult = await saveEmployeeToGoogle(nextState);
          if (!employeeResult?.ok) throw new Error(employeeResult?.message || 'Employee sync failed.');
          const result = await archiveEmployeeInGoogle(employeeId, nextState.isArchived);
          if (!result?.ok) throw new Error(result?.message || 'Employee archive sync failed.');
          clearGoogleSyncError();
        } catch (error) {
          reportGoogleSyncError('Employee archive sync failed', error);
        }
      }

      saveState();
      renderNavigation();
    }

    if (target.classList.contains('delete-employee')) {
      const employeeId = target.dataset.employeeId;
      const employee = getEmployee(employeeId);
      if (!employee) return;

      const confirmed = window.confirm(`Delete ${employee.name} and all local references?`);
      if (!confirmed) return;

      state.employees = state.employees.filter((current) => current.id !== employeeId);
      saveState();
      renderNavigation();

      if (googleScriptConfig.enabled) {
        try {
          const result = await deleteEmployeeInGoogle(employeeId);
          if (!result?.ok && result?.message !== 'Employee not found') {
            throw new Error(result?.message || 'Employee delete sync failed.');
          }
          clearGoogleSyncError();
        } catch (error) {
          reportGoogleSyncError('Employee delete sync failed', error);
        }
      }
    }

  });

  document.addEventListener('submit', async (event) => {
    const target = event.target;
    if (target.id === 'supervisors-form') {
      event.preventDefault();
      const names = [...new Set(
        document.getElementById('supervisors-list').value
          .split(/\r?\n/)
          .map((name) => name.trim())
          .filter(Boolean)
      )];
      const error = document.getElementById('supervisors-error');
      if (!names.length) {
        error.textContent = 'Enter at least one supervisor name.';
        return;
      }

      try {
        if (googleScriptConfig.enabled) {
          const result = await saveAppSettingsToGoogle({ supervisors: names });
          if (!result?.ok) throw new Error(result?.message || 'Supervisor settings sync failed.');
          state.supervisors = result.settings?.supervisors || names;
        } else {
          state.supervisors = names;
        }
        saveState();
        renderNavigation();
      } catch (syncError) {
        error.textContent = syncError.message || 'Could not save supervisor names.';
        reportGoogleSyncError('Supervisor sync failed', syncError);
      }
      return;
    }

    if (target.id === 'employee-form') {
      event.preventDefault();
      const formData = new FormData(target);
      const employee = normalizeEmployee({
        id: crypto.randomUUID(),
        name: String(formData.get('name') || '').trim(),
        startDate: String(formData.get('startDate') || ''),
        contractType: String(formData.get('contractType') || ''),
        active: true,
        status: 'active',
        isArchived: false,
        albumFolderId: '',
        photos: [],
      });

      state.employees = [...state.employees, employee];
      saveState();
      renderNavigation();
      await syncEmployeeToGoogle(employee);
      return;
    }

    if (target.id === 'inspection-form') {
      event.preventDefault();

      const room = document.getElementById('inspection-room')?.value;
      const roomTimeStandard = getRoomTimeStandard(room);
      const timeSpentValue = document.getElementById('inspection-time-spent')?.value ?? '';
      if (timeSpentValue !== '' && (!Number.isInteger(Number(timeSpentValue)) || Number(timeSpentValue) < 0)) {
        window.alert('Enter time spent as a whole number of minutes (0 or more).');
        return;
      }
      const date = document.getElementById('inspection-date')?.value || state.workingDate;
      const status = document.getElementById('inspection-status')?.value;
      const employeeId = document.getElementById('inspection-assignee')?.value;
      const inspector = document.getElementById('inspector-name')?.value;
      const positive = document.getElementById('positive-feedback')?.value || '';
      const development = document.getElementById('development-feedback')?.value || '';

      const results = [];
      let totalPossible = 0;
      let earned = 0;
      let failed = 0;

      for (const section of state.sections) {
        for (const item of section.items) {
          const selected = document.querySelector(`input[name="result-${item.id}"]:checked`);
          const value = selected?.value;
          if (!value) {
            window.alert(`Answer every checklist item. Missing: ${item.label}`);
            return;
          }
          if (value !== 'na') {
            totalPossible += item.points;
          }
          if (value === 'pass') {
            earned += item.points;
          } else if (value === 'fail') {
            failed += 1;
          }
          const description = value === 'fail'
            ? document.getElementById(`issue-${item.id}`)?.value.trim() || ''
            : '';
          if (value === 'fail' && !description) {
            window.alert(`Add a correction comment for: ${item.label}`);
            document.getElementById(`issue-${item.id}`)?.focus();
            return;
          }
          const correctionAction = value === 'fail'
            ? document.getElementById(`correction-action-${item.id}`)?.value || ''
            : '';
          if (value === 'fail' && !correctionAction) {
            window.alert(`Record whether the employee corrected immediately or was sent back for: ${item.label}`);
            document.getElementById(`correction-action-${item.id}`)?.focus();
            return;
          }
          const correction = value === 'fail' ? {
            description,
            responsibility: document.getElementById(`responsibility-${item.id}`)?.value || '',
            correctionAction,
            photos: getEmployeeAlbum(getEmployee(employeeId))
              .filter((photo) => photo.itemId === item.id && photo.date === date && photo.room === room)
                .map((photo) => ({ id: photo.id, name: photo.name, url: photo.url, driveUrl: photo.driveUrl })),
          } : null;
          results.push({ itemId: item.id, category: section.name, value, label: item.label, points: item.points, correction });
        }
      }

      const percent = totalPossible ? Math.round((earned / totalPossible) * 100) : 0;
      const inspection = {
        id: crypto.randomUUID(),
        date,
        room,
        roomCategory: roomTimeStandard?.category || '',
        standardTimeMinutes: roomTimeStandard?.minutes || '',
        timeSpentMinutes: timeSpentValue === '' ? '' : Number(timeSpentValue),
        status,
        employeeId,
        inspector,
        positive,
        development,
        percent,
        failed,
        scored: earned,
        possible: totalPossible,
        version: state.version,
        results,
        corrections: results.filter((result) => result.correction).map((result) => ({
          itemId: result.itemId,
          category: result.category,
          label: result.label,
          ...result.correction,
        })),
      };

      state.inspections.push(inspection);
      saveState();
      syncInspectionToGoogle(inspection);
      renderNavigation();
    }
  });

  document.addEventListener('input', (event) => {
    const target = event.target;
    if (target.matches('[data-planner-start]')) {
      const row = state.timePlan.find((item) => item.id === target.dataset.plannerStart);
      if (row) {
        row.startTime = target.value;
        saveState();
        const finishElement = document.getElementById(`planner-finish-${row.id}`);
        if (finishElement) finishElement.textContent = getTimePlanFinishTime(row) || (getTimePlanRowMinutes(row) ? 'Set start time' : 'Add room counts');
      }
      return;
    }

    if (target.matches('[data-planner-field]')) {
      const row = state.timePlan.find((item) => item.id === target.dataset.plannerRow);
      const value = target.value;
      if (row && (value === '' || (Number.isInteger(Number(value)) && Number(value) >= 0))) {
        row[target.dataset.plannerField] = value === '' ? '' : Number(value);
        saveState();
        const rowTotal = document.getElementById(`planner-person-total-${row.id}`);
        const grandTotal = document.getElementById('planner-total-time');
        const workloadTotal = document.getElementById('planner-total-workload');
        const finishElement = document.getElementById(`planner-finish-${row.id}`);
        if (rowTotal) rowTotal.textContent = formatDuration(getTimePlanRowMinutes(row));
        if (grandTotal) {
          grandTotal.textContent = formatDuration(
            state.timePlan.reduce((total, item) => total + getTimePlanShiftMinutes(item), 0)
          );
        }
        if (workloadTotal) {
          workloadTotal.textContent = formatDuration(
            state.timePlan.reduce((total, item) => total + getTimePlanRowMinutes(item), 0)
          );
        }
        if (finishElement) finishElement.textContent = getTimePlanFinishTime(row) || (getTimePlanRowMinutes(row) ? 'Set start time' : 'Add room counts');
      }
      return;
    }

    if (target.id === 'inspection-time-spent') {
      updateRoomTimePreview();
    }
    if (target.matches('[data-draft-label]') || target.matches('[data-draft-points]')) {
      const [sectionIndex, itemIndex] = target.dataset.draftLabel ? target.dataset.draftLabel.split('-') : target.dataset.draftPoints.split('-');
      const section = state.draftSections[Number(sectionIndex)];
      const item = section.items[Number(itemIndex)];
      if (target.dataset.draftLabel) item.label = target.value;
      if (target.dataset.draftPoints) item.points = Number(target.value || 1);
      saveState();
    }
  });

  updateInspectionScore();
  updateRoomTimePreview();
};

const updateRoomTimePreview = () => {
  const roomNumber = document.getElementById('inspection-room')?.value;
  const actualInput = document.getElementById('inspection-time-spent');
  const standardElement = document.getElementById('room-time-standard');
  const varianceElement = document.getElementById('room-time-variance');
  if (!actualInput || !standardElement || !varianceElement) return;

  const standard = getRoomTimeStandard(roomNumber);
  if (!standard) {
    standardElement.textContent = 'No standard time set';
    varianceElement.textContent = 'Enter time spent to compare with the room standard.';
    return;
  }
  standardElement.textContent = `${standard.category} · ${standard.minutes} min standard`;

  if (actualInput.value === '') {
    varianceElement.textContent = 'Enter time spent to compare with the room standard.';
    return;
  }

  const actualMinutes = Number(actualInput.value);
  if (!Number.isInteger(actualMinutes) || actualMinutes < 0) {
    varianceElement.textContent = 'Enter a whole number of minutes (0 or more).';
    return;
  }
  varianceElement.textContent = `${actualMinutes} min actual · ${formatTimeVariance(actualMinutes, standard.minutes)}`;
};

const getAssessment = (percent) => {
  if (percent >= 97) return 'Excellent';
  if (percent >= 93) return 'Very good';
  if (percent >= 90) return 'Good';
  if (percent >= 85) return 'Needs improvement';
  return 'Unsatisfactory';
};

const updateInspectionScore = () => {
  let points = 0;
  let possible = 0;
  let failed = 0;

  state.sections.forEach((section) => {
    section.items.forEach((item) => {
      const checked = document.querySelector(`input[name="result-${item.id}"]:checked`);
      if (!checked) return;
      const value = checked.value;
      if (value === 'na') return;
      possible += item.points;
      if (value === 'pass') points += item.points;
      if (value === 'fail') failed += 1;
    });
  });

  const scorePoints = document.getElementById('score-points');
  const scorePercent = document.getElementById('score-percent');
  const scoreFails = document.getElementById('score-fails');
  const scoreAssessment = document.getElementById('score-assessment');
  const percent = possible ? Math.round((points / possible) * 100) : 0;

  if (scorePoints) scorePoints.textContent = `${points} / ${possible}`;
  if (scorePercent) scorePercent.textContent = `${percent}%`;
  if (scoreFails) scoreFails.textContent = String(failed);
  if (scoreAssessment) scoreAssessment.textContent = getAssessment(percent);
};

const setActiveSection = (sectionIndex) => {
  const previousSection = state.activeSection;
  state.activeSection = Math.max(0, Math.min(sectionIndex, state.sections.length - 1));
  document.querySelectorAll('.tab-btn').forEach((button) => {
    button.classList.toggle('active', Number(button.dataset.sectionIndex) === state.activeSection);
  });
  document.querySelectorAll('[data-section-panel]').forEach((panel) => {
    panel.classList.toggle('hidden', Number(panel.dataset.sectionPanel) !== state.activeSection);
  });
  saveState();
  if (state.activeSection !== previousSection) {
    requestAnimationFrame(() => {
      document.querySelector(`[data-section-panel="${state.activeSection}"] h3`)
        ?.scrollIntoView({ behavior: 'auto', block: 'start' });
    });
  }
};

registerGoogleSync();
if (googleScriptConfig.enabled) app.textContent = 'Loading shared data...';
syncSharedDataFromGoogle().finally(() => {
  renderNavigation();
  attachEventHandlers();
});
