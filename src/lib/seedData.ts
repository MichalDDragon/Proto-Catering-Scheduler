import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { DEFAULT_OPPORTUNITY_CATEGORIES } from '../types/operations';

/**
 * Seeds the 5 default work opportunity categories and roles into Firestore.
 */
export async function seedDefaultOpportunityCategories(uid: string): Promise<void> {
  const batch = writeBatch(db);
  const now = serverTimestamp();

  for (const cat of DEFAULT_OPPORTUNITY_CATEGORIES) {
    batch.set(doc(db, 'opportunityCategories', cat.id), {
      name: cat.name,
      roles: cat.roles,
      sortOrder: cat.sortOrder,
      visibility: 'team',
      createdBy: uid,
      createdAt: now,
      updatedAt: now,
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'batch/seedDefaultOpportunityCategories');
  }
}

/**
 * Seeds Have Some Charisma (DMV catering & hospitality) operational base records into Firestore.
 * Uses a single atomic writeBatch and adheres strictly to firebase-blueprint.json.
 */
export async function seedSampleOperationsData(uid: string): Promise<void> {
  const batch = writeBatch(db);
  const now = serverTimestamp();

  const opportunities = [
    {
      id: 'opp_hsc_charisma_luxe_wedding',
      title: 'Banquet Servers — Charisma Luxe Wedding Reception',
      category: 'Catering Event',
      eventName: 'Carter & Brooks Wedding (Charisma Luxe)',
      venue: 'Georgetown Conservatory Hall, Washington, D.C.',
      eventDate: '2026-11-21',
      startTime: '15:00',
      endTime: '23:30',
      roleNeeded: 'Banquet Server',
      hourlyRate: 28,
      slotsTotal: 8,
      slotsFilled: 5,
      dressCode: 'Crisp black bistro shirt, tailored black slacks, non-slip black dress shoes',
      notes:
        'Full-service plated dinner for 220 guests featuring HSC signature braised chicken, herb-crusted salmon with beurre blanc, charcuterie grazing display, and strawberry key lime pie.',
      status: 'open',
      visibility: 'team',
      createdBy: uid,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'opp_hsc_capitol_hill_delivery',
      title: 'Corporate & Gov Drop-Off — Capitol Hill Leadership Briefing',
      category: 'Delivery',
      eventName: 'Federal Agency Policy Briefing',
      venue: 'Constitution Ave NW, Washington, D.C.',
      eventDate: '2026-11-20',
      startTime: '09:30',
      endTime: '13:30',
      roleNeeded: 'Delivery & Setup Specialist',
      hourlyRate: 26,
      slotsTotal: 2,
      slotsFilled: 1,
      dressCode: 'Have Some Charisma polo, dark utility pants, non-slip shoes',
      notes:
        'Hot lunch buffet + individual & vegan charcuterie boards for 140 attendees. Government building dock clearance required; bring photo ID.',
      status: 'open',
      visibility: 'team',
      createdBy: uid,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'opp_hsc_rockville_prep',
      title: 'Weekend Event Culinary Prep — Rockville Commissary',
      category: 'Prep',
      eventName: 'Weekend Wedding & Corporate Prep',
      venue: 'Have Some Charisma Commissary, Rockville, MD',
      eventDate: '2026-11-20',
      startTime: '07:00',
      endTime: '15:00',
      roleNeeded: 'Prep Cook',
      hourlyRate: 25,
      slotsTotal: 4,
      slotsFilled: 2,
      dressCode: 'Chef coat, apron, hair net/cap, closed-toe non-slip kitchen shoes',
      notes:
        'Portioning mini crab cakes, Thai chili meatballs, handcrafted shrimp wontons, signature bruschetta topping, and red pepper-crusted tofu trays.',
      status: 'open',
      visibility: 'team',
      createdBy: uid,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'opp_hsc_bethesda_pickup',
      title: 'Late-Night Equipment Pick-up — Bethesda Executive Reception',
      category: 'Pick-up',
      eventName: 'Bethesda Biotech Reception',
      venue: 'Woodmont Ave Pavilion, Bethesda, MD',
      eventDate: '2026-11-22',
      startTime: '21:30',
      endTime: '23:45',
      roleNeeded: 'Equipment Pick-up Driver',
      hourlyRate: 27,
      slotsTotal: 2,
      slotsFilled: 1,
      dressCode: 'Have Some Charisma polo, dark pants, work gloves recommended',
      notes:
        'Retrieve brass chafing dishes, charcuterie boards, beverage dispensers, and linen bags. Reconcile count against event manifest before leaving venue.',
      status: 'open',
      visibility: 'team',
      createdBy: uid,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'opp_hsc_commissary_cleanup',
      title: 'Post-Weekend Wash & Smallwares Organizing — Rockville',
      category: 'Clean-up and Organizing',
      eventName: 'Sunday Commissary Reset',
      venue: 'Have Some Charisma Commissary, Rockville, MD',
      eventDate: '2026-11-23',
      startTime: '09:00',
      endTime: '14:00',
      roleNeeded: 'Equipment & Inventory Organizer',
      hourlyRate: 23,
      slotsTotal: 3,
      slotsFilled: 2,
      dressCode: 'Comfortable dark workwear, waterproof non-slip kitchen shoes',
      notes:
        'Unload returned vans, sanitize Cambro carriers and wood charcuterie boards, sort linens for laundry pickup, and restock event kits.',
      status: 'open',
      visibility: 'team',
      createdBy: uid,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const standards = [
    {
      id: 'std_hsc_haccp_temp',
      title: 'HSC Hot & Cold Holding Temperature Control (HACCP)',
      category: 'Food Safety & HACCP',
      threshold: 'Hot ≥ 140°F (60°C) · Cold ≤ 41°F (5°C)',
      summary:
        'All TCS fusion entrées (braised chicken, salmon, mini crab cakes) and cold charcuterie/seafood items must be probed at Rockville commissary departure, DMV venue arrival, and every 2 hours during service.',
      requirements: [
        'Sanitize digital probe thermometer with alcohol wipe before every reading.',
        'Record departure and venue-arrival temperatures directly on the Deliveries dispatch card.',
        'Keep cold charcuterie cheeses, cured meats, and shrimp wontons at or below 41°F during transit.',
        'Discard any TCS food held in the 41°F–139°F danger zone for more than 4 hours.',
      ],
      mandatory: true,
      revision: 'Rev 4.2',
      visibility: 'team',
      updatedBy: uid,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'std_hsc_allergen_vegan',
      title: 'Allergen, Shellfish & Plant-Based Isolation Standard',
      category: 'Allergen Protocol',
      threshold: 'Zero cross-contact · Separate vegan & shellfish handling',
      summary:
        'Have Some Charisma menus combine seafood (mini crab cakes, shrimp wontons) alongside vegan curry, red pepper-crusted tofu, and vegan charcuterie. Strict separation is mandatory from prep through service.',
      requirements: [
        'Pack vegan charcuterie boards, tofu, and allergen-free meals in sealed top-shelf carriers.',
        'Never share tongs, cutting boards, or platters between shellfish items and vegan/vegetarian dishes.',
        'Place printed allergen & dietary tent cards in front of every buffet and grazing item prior to guest arrival.',
        'Confirm plated special-diet table and seat numbers with the Event Captain 15 minutes before dinner drop.',
      ],
      mandatory: true,
      revision: 'Rev 3.3',
      visibility: 'team',
      updatedBy: uid,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'std_hsc_uniform_hospitality',
      title: 'Have Some Charisma Uniform & Warm Hospitality Standard',
      category: 'Uniform & Grooming',
      threshold: 'Crew inspection 15 min prior to call time',
      summary:
        'As a family-run DMV hospitality team, every crew member upholds polished presentation and warm, attentive guest engagement at weddings, corporate briefings, and private chef events.',
      requirements: [
        'Pressed black bistro attire or HSC polo (per shift brief) with zero stains or wrinkles.',
        'Closed-toe, slip-resistant black footwear; hair secured cleanly during all food handling.',
        'Greet guests warmly, know the full menu flavor profile (Latin, Italian, Greek, Indian, Asian fusion), and escalate dietary questions immediately.',
      ],
      mandatory: true,
      revision: 'Rev 2.6',
      visibility: 'team',
      updatedBy: uid,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'std_hsc_charcuterie_buffet',
      title: 'Charcuterie Grazing & Buffet Presentation Standard',
      category: 'Buffet & Plating',
      threshold: 'Swap pans at 30% remaining · Garnish fresh every reset',
      summary:
        'Maintain vibrant, abundant Charisma Luxe presentation on grazing tables, bruschetta platters, and hot chafing stations throughout service.',
      requirements: [
        'Keep sliced cheeses, prosciutto, olives, and crackers tightly arranged; refresh depleted boards from backup chilled trays.',
        'Swap hotel pans at 30% remaining rather than topping off old product.',
        'Wipe chafing rims, beverage dispenser spigots, and dessert displays every 15 minutes.',
      ],
      mandatory: false,
      revision: 'Rev 2.1',
      visibility: 'team',
      updatedBy: uid,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const procedures = [
    {
      id: 'proc_hsc_dmv_load_in',
      title: 'DMV Venue Load-In & Satellite Kitchen Staging',
      phase: 'Load-In & Staging',
      estimatedMinutes: 45,
      summary:
        'Standard setup sequence for Washington, D.C., Maryland, and Virginia venues, including federal/corporate loading dock check-in and sanitation station setup.',
      steps: [
        'Check in with venue coordinator or building security with photo ID and confirm freight elevator access.',
        'Unload handwashing station, sanitizer buckets (200 ppm quat), and dedicated allergen utensil kits first.',
        'Stage hot Cambros (HSC braised chicken, jerk chicken, sides) and cold charcuterie carriers clear of exits.',
        'Verify venue electrical circuits before plugging in induction warmers or beverage urns.',
        'Probe arrival food temperatures and log readings in the Deliveries module.',
        'Hold a 5-minute crew huddle covering menu items, vegan/shellfish allergens, and event timeline.',
      ],
      urgent: false,
      visibility: 'team',
      createdBy: uid,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'proc_hsc_cold_chain_dispatch',
      title: 'Rockville Commissary Pre-Departure & Cold-Chain Check',
      phase: 'Transport & Cold Chain',
      estimatedMinutes: 20,
      summary:
        'Mandatory dispatch inspection for Have Some Charisma fleet vans and rented event box trucks before departing Rockville for D.C. or Virginia venues.',
      steps: [
        'Inspect cargo bay cleanliness, ratchet straps, and liftgate operation (for rented box trucks).',
        'Pre-cool refrigerated cargo bay to 38°F or pack eutectic cold plates for charcuterie and seafood carriers.',
        'Cross-check all Cambros, charcuterie boards, chafing frames, and custom lemonade/tea dispensers against the manifest.',
        'Secure speed racks and glass racks tightly to prevent shifting on Beltway / I-270 transit.',
        'Log departure temperature and verify rental truck return deadline if using a rented vehicle.',
      ],
      urgent: true,
      visibility: 'team',
      createdBy: uid,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'proc_hsc_charcuterie_beverage',
      title: 'Charisma Luxe Charcuterie & Beverage Station Setup',
      phase: 'Service Execution',
      estimatedMinutes: 30,
      summary:
        'Step-by-step build for signature HSC charcuterie displays, bruschetta hors d’oeuvres, and house-made lemonade/iced tea & bar stations.',
      steps: [
        'Sanitize table surfaces, drape pressed linens, and position tiered wooden risers.',
        'Unwrap chilled charcuterie boards (keeping vegan charcuterie on its own labeled riser).',
        'Stage toasted French bread signature bruschetta, mini crab cakes, and Thai chili meatballs with dedicated tongs.',
        'Fill custom lemonade and iced tea dispensers with fresh garnish, ice scoops, and cocktail napkins.',
        'Confirm allergen & menu signage is visible at every station 10 minutes before guest doors open.',
      ],
      urgent: false,
      visibility: 'team',
      createdBy: uid,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'proc_hsc_strike_reconciliation',
      title: 'Post-Event Strike, Pick-up & Commissary Reconciliation',
      phase: 'Breakdown & Sanitation',
      estimatedMinutes: 40,
      summary:
        'Orderly breakdown and equipment return protocol ensuring all chafing dishes, boards, and rental items return cleanly to Rockville.',
      steps: [
        'Extinguish Sterno cans with metal lids and allow 15 minutes to cool before packing.',
        'Scrape and rack china/glassware; bag soiled linens separately from dry serving hardware.',
        'Reconcile all chafing frames, charcuterie boards, Cambros, and dispensers against the delivery manifest.',
        'Sanitize venue prep tables, sweep kitchen area, and capture sign-off photo for venue manager.',
        'Load vehicle in reverse order and confirm cargo doors latched before departing for Rockville.',
      ],
      urgent: false,
      visibility: 'team',
      createdBy: uid,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const vehicles = [
    {
      id: 'veh_sprinter_reefer_01',
      name: 'Sprinter Reefer #1',
      ownership: 'company',
      vehicleType: 'Refrigerated Van',
      licensePlate: 'CAT-4821',
      capacityNote: '10 Cambros · 38°F Thermo King · 200 guests',
      refrigerated: true,
      status: 'assigned',
      rentalVendor: '',
      rentalConfirmation: '',
      rentalStartDate: '',
      rentalEndDate: '',
      dailyRate: 0,
      assignedEventName: 'St. Jude Oncology Symposium',
      notes: 'Primary cold-chain van. Spare probe kit stored in glovebox.',
      visibility: 'team',
      createdBy: uid,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'veh_cargo_van_02',
      name: 'Ford Transit Cargo #2',
      ownership: 'company',
      vehicleType: 'Cargo Van',
      licensePlate: 'CAT-9104',
      capacityNote: '8 Cambros · Dry goods & bar kits · 150 guests',
      refrigerated: false,
      status: 'available',
      rentalVendor: '',
      rentalConfirmation: '',
      rentalStartDate: '',
      rentalEndDate: '',
      dailyRate: 0,
      assignedEventName: '',
      notes: 'Equipped with folding ramps and 4 heavy-duty speed-rack straps.',
      visibility: 'team',
      createdBy: uid,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'veh_penske_box_16ft',
      name: '16ft Box Truck w/ Liftgate (Penske)',
      ownership: 'rental',
      vehicleType: 'Box Truck',
      licensePlate: 'PNK-772A',
      capacityNote: '24 Cambros · 6 Speed Racks · 350 guests',
      refrigerated: false,
      status: 'assigned',
      rentalVendor: 'Penske Truck Rental',
      rentalConfirmation: 'PNK-884129',
      rentalStartDate: '2026-11-20',
      rentalEndDate: '2026-11-22',
      dailyRate: 185,
      assignedEventName: 'Meridian Foundation Gala',
      notes: 'Rented for high-volume gala china, tables, and hot-box load-in. Return with full diesel tank by 10:00 AM Sunday.',
      visibility: 'team',
      createdBy: uid,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'veh_enterprise_reefer_rental',
      name: '14ft Refrigerated Box (Enterprise)',
      ownership: 'rental',
      vehicleType: 'Refrigerated Van',
      licensePlate: 'ENT-339K',
      capacityNote: '18 Cambros · Dual-zone cooling · 280 guests',
      refrigerated: true,
      status: 'available',
      rentalVendor: 'Enterprise Truck Rental',
      rentalConfirmation: 'ENT-559014',
      rentalStartDate: '2026-11-21',
      rentalEndDate: '2026-11-23',
      dailyRate: 240,
      assignedEventName: 'Harbor Tech Executive Summit',
      notes: 'Pickup at Airport Commercial Branch at 07:00 AM. Standby power cord included.',
      visibility: 'team',
      createdBy: uid,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const deliveries = [
    {
      id: 'del_st_jude_symposium',
      eventName: 'St. Jude Oncology Symposium',
      clientName: 'Dr. Hannah Morales',
      destinationAddress: '1200 Medical Center Pkwy, North Loading Dock',
      deliveryDate: '2026-11-20',
      windowStart: '10:30',
      windowEnd: '11:00',
      guestCount: 140,
      driverId: uid,
      driverName: 'Assigned Dispatch',
      vehicleId: 'veh_sprinter_reefer_01',
      vehicleName: 'Sprinter Reefer #1',
      vehicleOwnership: 'company',
      equipmentManifest: [
        '6x Insulated Cambro Carriers',
        '140x Individually Labeled Allergen-Safe Boxes',
        '4x Thermal Coffee Cambros',
        '2x Rolling Bus Carts',
      ],
      departureTempF: '39°F',
      arrivalTempF: '',
      recipientName: '',
      notes: 'Security check at North Gate; call ext. 4402 upon arrival.',
      status: 'in_transit',
      visibility: 'team',
      createdBy: uid,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'del_meridian_gala',
      eventName: 'Meridian Foundation Gala',
      clientName: 'Elena Vance, Events Director',
      destinationAddress: '420 Oak St, Civic Conservatory Hall',
      deliveryDate: '2026-11-21',
      windowStart: '14:00',
      windowEnd: '15:00',
      guestCount: 260,
      driverId: '',
      driverName: 'Unassigned',
      vehicleId: 'veh_penske_box_16ft',
      vehicleName: '16ft Box Truck w/ Liftgate (Penske)',
      vehicleOwnership: 'rental',
      equipmentManifest: [
        '12x Brass Chafing Dishes',
        '6x Insulated Speed Racks',
        '280x Charger Plates & Flatware Rolls',
        '18x White Damask Table Linens',
      ],
      departureTempF: '',
      arrivalTempF: '',
      recipientName: '',
      notes: 'Use rear freight elevator (max height 8ft). Rental truck liftgate required.',
      status: 'packed',
      visibility: 'team',
      createdBy: uid,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'del_harbor_summit',
      eventName: 'Harbor Tech Executive Summit',
      clientName: 'Marcus Chen',
      destinationAddress: 'Pier 14 Pavilion, Suite B',
      deliveryDate: '2026-11-22',
      windowStart: '06:45',
      windowEnd: '07:15',
      guestCount: 180,
      driverId: '',
      driverName: 'Unassigned',
      vehicleId: 'veh_enterprise_reefer_rental',
      vehicleName: '14ft Refrigerated Box (Enterprise)',
      vehicleOwnership: 'rental',
      equipmentManifest: [
        '8x Hot Cambro Carriers',
        '6x Cold Pastry & Parfait Trays',
        '4x Induction Warmers + Extension Cords',
        '1x Allergen Sign Kit',
      ],
      departureTempF: '',
      arrivalTempF: '',
      recipientName: '',
      notes: 'Early morning pier gate code 4829#. Keep dairy & smoked salmon at <= 40°F.',
      status: 'scheduled',
      visibility: 'team',
      createdBy: uid,
      createdAt: now,
      updatedAt: now,
    },
  ];

  for (const cat of DEFAULT_OPPORTUNITY_CATEGORIES) {
    batch.set(doc(db, 'opportunityCategories', cat.id), {
      name: cat.name,
      roles: cat.roles,
      sortOrder: cat.sortOrder,
      visibility: 'team',
      createdBy: uid,
      createdAt: now,
      updatedAt: now,
    });
  }
  for (const item of opportunities) {
    const { id, ...data } = item;
    batch.set(doc(db, 'opportunities', id), data);
  }
  for (const item of standards) {
    const { id, ...data } = item;
    batch.set(doc(db, 'standards', id), data);
  }
  for (const item of procedures) {
    const { id, ...data } = item;
    batch.set(doc(db, 'procedures', id), data);
  }
  for (const item of vehicles) {
    const { id, ...data } = item;
    batch.set(doc(db, 'vehicles', id), data);
  }
  for (const item of deliveries) {
    const { id, ...data } = item;
    batch.set(doc(db, 'deliveries', id), data);
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'batch/seedSampleOperationsData');
  }
}
