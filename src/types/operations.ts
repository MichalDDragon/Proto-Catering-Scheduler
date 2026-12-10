import type { Timestamp } from 'firebase/firestore';

export type UserRole = 'manager' | 'employee';

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  role: UserRole;
  department: string;
  phone: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface TeamDirectoryEntry {
  uid: string;
  displayName: string;
  role: UserRole;
  department: string;
  visibility: 'team';
  updatedAt: Timestamp;
}

export type OpportunityStatus = 'open' | 'filled' | 'completed' | 'cancelled';

export type OpportunityCategory = string;

export interface OpportunityCategoryRecord {
  id: string;
  name: string;
  roles: string[];
  sortOrder: number;
  visibility: 'team';
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export const DEFAULT_OPPORTUNITY_CATEGORIES: Array<{
  id: string;
  name: string;
  roles: string[];
  sortOrder: number;
}> = [
  {
    id: 'cat_catering_event',
    name: 'Catering Event',
    sortOrder: 0,
    roles: [
      'Event Captain',
      'Banquet Server',
      'Bartender',
      'Buffet Attendant',
      'Action Station Chef',
      'Food Runner',
      'Busser / Table Reset',
    ],
  },
  {
    id: 'cat_delivery',
    name: 'Delivery',
    sortOrder: 1,
    roles: [
      'Delivery Driver',
      'Delivery & Setup Specialist',
      'Box Truck Driver (Liftgate)',
      'Load-In Assistant',
      'Cold-Chain Courier',
    ],
  },
  {
    id: 'cat_pick_up',
    name: 'Pick-up',
    sortOrder: 2,
    roles: [
      'Equipment Pick-up Driver',
      'Strike & Pack-Out Specialist',
      'Rental Return Driver',
      'Linen & Dishware Collector',
    ],
  },
  {
    id: 'cat_clean_up_organizing',
    name: 'Clean-up and Organizing',
    sortOrder: 3,
    roles: [
      'Dishwasher / Utility Steward',
      'Commissary Sanitation Lead',
      'Equipment & Inventory Organizer',
      'Truck Unload & Wash Crew',
      'Linen & Smallwares Sorter',
    ],
  },
  {
    id: 'cat_prep',
    name: 'Prep',
    sortOrder: 4,
    roles: [
      'Prep Cook',
      'Garde Manger (Cold Prep)',
      'Pastry & Bakery Prep',
      'Dietary & Allergen Prep Specialist',
      'Pack-Out & Labeling Coordinator',
    ],
  },
];

export type OpportunityFieldType = 'text' | 'textarea' | 'number' | 'date' | 'time';

export interface OpportunityFieldDef {
  id: string;
  label: string;
  fieldType: OpportunityFieldType;
  placeholder: string;
  required: boolean;
  sortOrder: number;
  visibility: 'team';
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface CustomFieldValue {
  label: string;
  value: string;
}

export interface WorkOpportunity {
  id: string;
  title: string;
  category?: OpportunityCategory;
  eventName: string;
  venue: string;
  locations?: string[];
  eventDate: string;
  startTime: string;
  endTime: string;
  roleNeeded: string;
  hourlyRate: number;
  slotsTotal: number;
  slotsFilled: number;
  dressCode: string;
  notes: string;
  customFields?: CustomFieldValue[];
  status: OpportunityStatus;
  visibility: 'team';
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export type ShiftClaimStatus = 'claimed' | 'approved' | 'declined' | 'withdrawn';

export interface ShiftClaim {
  id: string;
  opportunityId: string;
  userId: string;
  employeeName: string;
  status: ShiftClaimStatus;
  note: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export type StandardCategory =
  | 'Food Safety & HACCP'
  | 'Uniform & Grooming'
  | 'Buffet & Plating'
  | 'Guest Service'
  | 'Allergen Protocol';

export const STANDARD_CATEGORIES: StandardCategory[] = [
  'Food Safety & HACCP',
  'Uniform & Grooming',
  'Buffet & Plating',
  'Guest Service',
  'Allergen Protocol',
];

export interface CateringStandard {
  id: string;
  title: string;
  category: StandardCategory;
  threshold: string;
  summary: string;
  requirements: string[];
  mandatory: boolean;
  revision: string;
  visibility: 'team';
  updatedBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface StandardAcknowledgment {
  id: string;
  standardId: string;
  userId: string;
  employeeName: string;
  revision: string;
  acknowledgedAt: Timestamp;
}

export type ProcedurePhase =
  | 'Pre-Event Prep'
  | 'Load-In & Staging'
  | 'Service Execution'
  | 'Breakdown & Sanitation'
  | 'Transport & Cold Chain';

export const PROCEDURE_PHASES: ProcedurePhase[] = [
  'Pre-Event Prep',
  'Load-In & Staging',
  'Service Execution',
  'Breakdown & Sanitation',
  'Transport & Cold Chain',
];

export interface Procedure {
  id: string;
  title: string;
  phase: ProcedurePhase;
  estimatedMinutes: number;
  summary: string;
  steps: string[];
  urgent?: boolean;
  visibility: 'team';
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface ProcedureRun {
  id: string;
  procedureId: string;
  eventName: string;
  operatorId: string;
  operatorName: string;
  completedStepIndices: number[];
  totalSteps: number;
  status: 'in_progress' | 'completed';
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export type VehicleOwnership = 'company' | 'rental';
export type VehicleType =
  | 'Refrigerated Van'
  | 'Box Truck'
  | 'Cargo Van'
  | 'SUV / Catering Car'
  | 'Cold Trailer';

export const VEHICLE_TYPES: VehicleType[] = [
  'Refrigerated Van',
  'Box Truck',
  'Cargo Van',
  'SUV / Catering Car',
  'Cold Trailer',
];

export type VehicleStatus = 'available' | 'assigned' | 'maintenance' | 'returned';

export interface FleetVehicle {
  id: string;
  name: string;
  ownership: VehicleOwnership;
  vehicleType: VehicleType;
  licensePlate: string;
  capacityNote: string;
  refrigerated: boolean;
  status: VehicleStatus;
  rentalVendor: string;
  rentalConfirmation: string;
  rentalStartDate: string;
  rentalEndDate: string;
  dailyRate: number;
  assignedEventName: string;
  notes: string;
  visibility: 'team';
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export type DeliveryStatus = 'scheduled' | 'packed' | 'in_transit' | 'delivered';

export interface DeliveryDispatch {
  id: string;
  eventName: string;
  clientName: string;
  destinationAddress: string;
  deliveryDate: string;
  windowStart: string;
  windowEnd: string;
  guestCount: number;
  driverId: string;
  driverName: string;
  vehicleId: string;
  vehicleName: string;
  vehicleOwnership: VehicleOwnership;
  equipmentManifest: string[];
  departureTempF: string;
  arrivalTempF: string;
  recipientName: string;
  notes: string;
  status: DeliveryStatus;
  visibility: 'team';
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export type NavSection =
  | 'overview'
  | 'opportunities'
  | 'standards'
  | 'procedures'
  | 'fleet'
  | 'deliveries';

/** Sanitizes and bounds string inputs to strictly satisfy firebase-blueprint.json maxLength constraints. */
export function boundString(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}

/** Sanitizes and bounds string arrays to strictly satisfy Firestore list length constraints. */
export function boundStringArray(items: string[], maxItems: number, maxItemLength = 240): string[] {
  return items
    .map((item) => item.trim().slice(0, maxItemLength))
    .filter((item) => item.length > 0)
    .slice(0, maxItems);
}

/** Generates a Firestore-safe document ID matching ^[a-zA-Z0-9_\-]+$. */
export function createSafeId(prefix: string): string {
  const randomPart = Math.random().toString(36).slice(2, 10);
  const timePart = Date.now().toString(36);
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '');
  return `${cleanPrefix}_${timePart}_${randomPart}`;
}

/** Returns all assigned work locations for an opportunity, falling back to primary venue. */
export function getOpportunityLocations(opp: Pick<WorkOpportunity, 'venue' | 'locations'>): string[] {
  if (opp.locations && opp.locations.length > 0) {
    const cleaned = opp.locations.map((loc) => loc.trim()).filter((loc) => loc.length > 0);
    if (cleaned.length > 0) return cleaned;
  }
  return opp.venue?.trim() ? [opp.venue.trim()] : [];
}

/** Formats a concise single-line summary of work locations for table rows and feeds. */
export function formatOpportunityLocationSummary(opp: Pick<WorkOpportunity, 'venue' | 'locations'>): string {
  const locs = getOpportunityLocations(opp);
  if (locs.length === 0) return '';
  if (locs.length === 1) return locs[0];
  return `${locs[0]} (+${locs.length - 1} more)`;
}
