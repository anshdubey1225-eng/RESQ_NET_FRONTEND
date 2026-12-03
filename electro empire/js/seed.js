/**
 * RESQNET — Initial Fictional Demo Data Seeder
 * Populates LocalStorage ONLY on first launch (or upon explicit Reset Demo Data).
 * All users, incidents, teams, and logs are simulated hackathon demo data.
 */
(function (global) {
  'use strict';

  function hoursAgoIso(hours) {
    return new Date(Date.now() - hours * 3600000).toISOString();
  }

  function minsAgoIso(mins) {
    return new Date(Date.now() - mins * 60000).toISOString();
  }

  function buildDemoUsers() {
    return [
      {
        id: 'USR-CIT-01',
        name: 'Maya Lin',
        email: 'citizen@resqnet.demo',
        password: 'Citizen@123',
        role: 'citizen',
        title: 'NYC Citizen Reporter',
        teamId: null
      },
      {
        id: 'USR-CRD-01',
        name: 'Alex Mercer',
        email: 'coordinator@resqnet.demo',
        password: 'Coord@123',
        role: 'coordinator',
        title: 'Lead Emergency Coordinator',
        teamId: null
      },
      {
        id: 'USR-RSP-01',
        name: 'Capt. Elena Vance',
        email: 'responder@resqnet.demo',
        password: 'Respond@123',
        role: 'responder',
        title: 'Response Team Lead (Manhattan Engine 42)',
        teamId: 'TM-01'
      },
      {
        id: 'USR-RSP-02',
        name: 'Dr. Marcus Cole',
        email: 'medic@resqnet.demo',
        password: 'Respond@123',
        role: 'responder',
        title: 'Trauma Squad Lead (Metro Trauma Unit 7)',
        teamId: 'TM-02'
      }
    ];
  }

  function buildDemoTeams() {
    return [
      {
        id: 'TM-01',
        name: 'Manhattan Engine 42',
        specialisation: 'Fire response team',
        membersCount: 6,
        availability: 'Available',
        currentIncidentId: null,
        completedMissions: 14,
        baseBorough: 'Manhattan'
      },
      {
        id: 'TM-02',
        name: 'Metro Trauma Unit 7',
        specialisation: 'Medical response team',
        membersCount: 4,
        availability: 'Busy',
        currentIncidentId: 'INC-1002',
        completedMissions: 21,
        baseBorough: 'Brooklyn'
      },
      {
        id: 'TM-03',
        name: 'Baxter Heavy Rescue 1',
        specialisation: 'Search and rescue team',
        membersCount: 8,
        availability: 'Busy',
        currentIncidentId: 'INC-1003',
        completedMissions: 11,
        baseBorough: 'Manhattan'
      },
      {
        id: 'TM-04',
        name: 'Harbor Hazmat & Disaster',
        specialisation: 'Disaster response team',
        membersCount: 7,
        availability: 'Available',
        currentIncidentId: null,
        completedMissions: 9,
        baseBorough: 'Staten Island'
      },
      {
        id: 'TM-05',
        name: 'Queens Rapid Response',
        specialisation: 'General emergency response team',
        membersCount: 5,
        availability: 'Available',
        currentIncidentId: null,
        completedMissions: 17,
        baseBorough: 'Queens'
      },
      {
        id: 'TM-06',
        name: 'Brooklyn Ladder 19',
        specialisation: 'Fire response team',
        membersCount: 6,
        availability: 'Busy',
        currentIncidentId: 'INC-1004',
        completedMissions: 19,
        baseBorough: 'Brooklyn'
      },
      {
        id: 'TM-07',
        name: 'Bronx Paramedic Squad 3',
        specialisation: 'Medical response team',
        membersCount: 4,
        availability: 'Available',
        currentIncidentId: null,
        completedMissions: 13,
        baseBorough: 'Bronx'
      }
    ];
  }

  function buildDemoIncidents() {
    var raw = [
      {
        id: 'INC-1001',
        title: 'Transformer Explosion at Midtown Substation',
        category: 'Explosion',
        severity: 'Critical',
        location: 'W 42nd St & 8th Ave',
        borough: 'Manhattan',
        lat: 40.7575,
        lng: -73.9899,
        description: 'High-voltage electrical blast near subway concourse; heavy smoke visible and commuters evacuating.',
        peopleAffected: 45,
        reportedAt: minsAgoIso(18),
        reporterName: 'Maya Lin',
        reporterContact: '555-0142',
        reporterEmail: 'citizen@resqnet.demo',
        status: 'Reported',
        assignedTeamId: null,
        dispatchedAt: null,
        inProgressAt: null,
        resolvedAt: null,
        notes: [
          { timestamp: minsAgoIso(18), author: 'Maya Lin (citizen)', text: 'Initial emergency report logged from 8th Ave plaza.' }
        ],
        mergedReportIds: []
      },
      {
        id: 'INC-1002',
        title: 'Multi-Vehicle Pileup on Atlantic Ave',
        category: 'Road accident',
        severity: 'Critical',
        location: 'Atlantic Ave & Flatbush Ave',
        borough: 'Brooklyn',
        lat: 40.6844,
        lng: -73.9775,
        description: 'Four vehicles collided near Barclays junction; two passengers require urgent trauma extraction.',
        peopleAffected: 9,
        reportedAt: minsAgoIso(44),
        reporterName: 'Jordan Reyes',
        reporterContact: '555-0198',
        reporterEmail: 'public@resqnet.demo',
        status: 'In Progress',
        assignedTeamId: 'TM-02',
        dispatchedAt: minsAgoIso(36),
        inProgressAt: minsAgoIso(24),
        resolvedAt: null,
        notes: [
          { timestamp: minsAgoIso(44), author: 'Jordan Reyes (citizen)', text: 'Report submitted with ambulance request.' },
          { timestamp: minsAgoIso(36), author: 'Alex Mercer (coordinator)', text: 'Dispatched Metro Trauma Unit 7.' },
          { timestamp: minsAgoIso(24), author: 'Dr. Marcus Cole (responder)', text: 'Arrived on scene. Triage and extraction underway.' }
        ],
        mergedReportIds: []
      },
      {
        id: 'INC-1003',
        title: 'Partial Scaffolding & Facade Collapse',
        category: 'Structural collapse',
        severity: 'Critical',
        location: '215 Fulton St, Lower Manhattan',
        borough: 'Manhattan',
        lat: 40.7115,
        lng: -74.0094,
        description: 'Construction scaffolding gave way during high winds; workers trapped on second-tier deck.',
        peopleAffected: 14,
        reportedAt: minsAgoIso(65),
        reporterName: 'Maya Lin',
        reporterContact: '555-0142',
        reporterEmail: 'citizen@resqnet.demo',
        status: 'Dispatched',
        assignedTeamId: 'TM-03',
        dispatchedAt: minsAgoIso(52),
        inProgressAt: null,
        resolvedAt: null,
        notes: [
          { timestamp: minsAgoIso(65), author: 'Maya Lin (citizen)', text: 'Scaffolding collapse observed outside commercial block.' },
          { timestamp: minsAgoIso(52), author: 'Alex Mercer (coordinator)', text: 'Baxter Heavy Rescue 1 dispatched immediately.' }
        ],
        mergedReportIds: []
      },
      {
        id: 'INC-1004',
        title: 'Three-Alarm Warehouse Fire in Red Hook',
        category: 'Fire',
        severity: 'High',
        location: '280 Beard St, Red Hook',
        borough: 'Brooklyn',
        lat: 40.6712,
        lng: -74.0114,
        description: 'Active flames in timber storage warehouse; adjacent pier structures threatened by embers.',
        peopleAffected: 12,
        reportedAt: minsAgoIso(92),
        reporterName: 'Samira Patel',
        reporterContact: '555-0117',
        reporterEmail: 'public@resqnet.demo',
        status: 'In Progress',
        assignedTeamId: 'TM-06',
        dispatchedAt: minsAgoIso(80),
        inProgressAt: minsAgoIso(61),
        resolvedAt: null,
        notes: [
          { timestamp: minsAgoIso(92), author: 'Samira Patel (citizen)', text: 'Heavy dark smoke rising over Beard St.' },
          { timestamp: minsAgoIso(80), author: 'Alex Mercer (coordinator)', text: 'Assigned Brooklyn Ladder 19.' },
          { timestamp: minsAgoIso(61), author: 'Brooklyn Ladder 19', text: 'Perimeter hose lines established; suppressing east wing.' }
        ],
        mergedReportIds: []
      },
      {
        id: 'INC-1005',
        title: 'Substation Smoke Near W 42nd St Plaza',
        category: 'Explosion',
        severity: 'High',
        location: 'W 42nd St & 9th Ave',
        borough: 'Manhattan',
        lat: 40.7582,
        lng: -73.9921,
        description: 'Loud boom and electrical smoke pouring from underground grate near 42nd St transit hub.',
        peopleAffected: 20,
        reportedAt: minsAgoIso(11),
        reporterName: 'Devon Brooks',
        reporterContact: '555-0183',
        reporterEmail: 'public@resqnet.demo',
        status: 'Reported',
        assignedTeamId: null,
        dispatchedAt: null,
        inProgressAt: null,
        resolvedAt: null,
        notes: [
          { timestamp: minsAgoIso(11), author: 'Devon Brooks (citizen)', text: 'Potential duplicate/related report near Midtown Substation.' }
        ],
        mergedReportIds: []
      },
      {
        id: 'INC-1006',
        title: 'Flash Flooding Under Queensboro Bridge Approach',
        category: 'Flood',
        severity: 'High',
        location: 'Queens Plaza South & 21st St',
        borough: 'Queens',
        lat: 40.7495,
        lng: -73.9389,
        description: 'Burst water main submerging underpass; three stranded commuter vans in 3ft of water.',
        peopleAffected: 16,
        reportedAt: minsAgoIso(50),
        reporterName: 'Nina Alvarez',
        reporterContact: '555-0166',
        reporterEmail: 'public@resqnet.demo',
        status: 'Reported',
        assignedTeamId: null,
        dispatchedAt: null,
        inProgressAt: null,
        resolvedAt: null,
        notes: [
          { timestamp: minsAgoIso(50), author: 'Nina Alvarez (citizen)', text: 'Water rising rapidly in eastbound lanes.' }
        ],
        mergedReportIds: []
      },
      {
        id: 'INC-1007',
        title: 'Cardiac Distress at Yankee Stadium Concourse',
        category: 'Medical emergency',
        severity: 'High',
        location: '1 E 161st St, Concourse',
        borough: 'Bronx',
        lat: 40.8296,
        lng: -73.9262,
        description: 'Adult visitor collapsed near Gate 4; bystander CPR initiated.',
        peopleAffected: 1,
        reportedAt: minsAgoIso(29),
        reporterName: 'Carlos Mendez',
        reporterContact: '555-0120',
        reporterEmail: 'public@resqnet.demo',
        status: 'Reported',
        assignedTeamId: null,
        dispatchedAt: null,
        inProgressAt: null,
        resolvedAt: null,
        notes: [
          { timestamp: minsAgoIso(29), author: 'Carlos Mendez (citizen)', text: 'AED requested at Gate 4 entrance.' }
        ],
        mergedReportIds: []
      },
      {
        id: 'INC-1008',
        title: 'Ferry Terminal Storm Surge & Dock Damage',
        category: 'Flood',
        severity: 'Medium',
        location: 'St. George Ferry Terminal',
        borough: 'Staten Island',
        lat: 40.6437,
        lng: -74.0736,
        description: 'Coastal surge flooded lower pedestrian ramp and dislodged mooring bumpers.',
        peopleAffected: 22,
        reportedAt: hoursAgoIso(2.5),
        reporterName: 'Owen Gallagher',
        reporterContact: '555-0155',
        reporterEmail: 'public@resqnet.demo',
        status: 'Reported',
        assignedTeamId: null,
        dispatchedAt: null,
        inProgressAt: null,
        resolvedAt: null,
        notes: [
          { timestamp: hoursAgoIso(2.5), author: 'Owen Gallagher (citizen)', text: 'Passengers rerouted to upper deck.' }
        ],
        mergedReportIds: []
      },
      {
        id: 'INC-1009',
        title: 'Commercial Kitchen Grease Fire Contained',
        category: 'Fire',
        severity: 'Medium',
        location: '34-12 Steinway St, Astoria',
        borough: 'Queens',
        lat: 40.7563,
        lng: -73.9196,
        description: 'Ventilation hood fire extinguished; smoke clearance and thermal inspection completed.',
        peopleAffected: 6,
        reportedAt: hoursAgoIso(6),
        reporterName: 'Maya Lin',
        reporterContact: '555-0142',
        reporterEmail: 'citizen@resqnet.demo',
        status: 'Resolved',
        assignedTeamId: 'TM-01',
        dispatchedAt: hoursAgoIso(5.8),
        inProgressAt: hoursAgoIso(5.6),
        resolvedAt: hoursAgoIso(4.9),
        notes: [
          { timestamp: hoursAgoIso(6), author: 'Maya Lin (citizen)', text: 'Smoke coming from restaurant roof vent.' },
          { timestamp: hoursAgoIso(5.8), author: 'Alex Mercer (coordinator)', text: 'Dispatched Manhattan Engine 42.' },
          { timestamp: hoursAgoIso(4.9), author: 'Capt. Elena Vance (responder)', text: 'Hotspots extinguished. Scene cleared.' }
        ],
        mergedReportIds: []
      },
      {
        id: 'INC-1010',
        title: 'Elevated Track Debris & Power Outage',
        category: 'Other',
        severity: 'Medium',
        location: '149th St & Grand Concourse',
        borough: 'Bronx',
        lat: 40.8183,
        lng: -73.9274,
        description: 'Fallen utility signage across northbound roadway; traffic signal outage at intersection.',
        peopleAffected: 8,
        reportedAt: hoursAgoIso(3.2),
        reporterName: 'Tasha Grant',
        reporterContact: '555-0131',
        reporterEmail: 'public@resqnet.demo',
        status: 'Reported',
        assignedTeamId: null,
        dispatchedAt: null,
        inProgressAt: null,
        resolvedAt: null,
        notes: [
          { timestamp: hoursAgoIso(3.2), author: 'Tasha Grant (citizen)', text: 'Intersection requires traffic safety barricade.' }
        ],
        mergedReportIds: []
      },
      {
        id: 'INC-1011',
        title: 'Bus & Delivery Van Collision on Queens Blvd',
        category: 'Road accident',
        severity: 'Medium',
        location: 'Queens Blvd & 63rd Dr, Rego Park',
        borough: 'Queens',
        lat: 40.7295,
        lng: -73.8617,
        description: 'Minor injuries reported; lane blockage cleared and patients treated on scene.',
        peopleAffected: 5,
        reportedAt: hoursAgoIso(18),
        reporterName: 'Liam Chen',
        reporterContact: '555-0190',
        reporterEmail: 'public@resqnet.demo',
        status: 'Resolved',
        assignedTeamId: 'TM-05',
        dispatchedAt: hoursAgoIso(17.8),
        inProgressAt: hoursAgoIso(17.5),
        resolvedAt: hoursAgoIso(16.7),
        notes: [
          { timestamp: hoursAgoIso(16.7), author: 'Queens Rapid Response', text: 'Roadway reopened after EMS evaluation.' }
        ],
        mergedReportIds: []
      },
      {
        id: 'INC-1012',
        title: 'Gas Odor Reported in Residential Basement',
        category: 'Other',
        severity: 'High',
        location: '412 E 14th St, East Village',
        borough: 'Manhattan',
        lat: 40.7312,
        lng: -73.9825,
        description: 'Strong mercaptan odor in ground floor hallway; utility shutoff and ventilation completed.',
        peopleAffected: 18,
        reportedAt: hoursAgoIso(26),
        reporterName: 'Maya Lin',
        reporterContact: '555-0142',
        reporterEmail: 'citizen@resqnet.demo',
        status: 'Resolved',
        assignedTeamId: 'TM-04',
        dispatchedAt: hoursAgoIso(25.8),
        inProgressAt: hoursAgoIso(25.5),
        resolvedAt: hoursAgoIso(24.6),
        notes: [
          { timestamp: hoursAgoIso(24.6), author: 'Harbor Hazmat & Disaster', text: 'Valve isolated and air quality readings normal.' }
        ],
        mergedReportIds: []
      },
      {
        id: 'INC-1013',
        title: 'Heat Exhaustion Cluster at Prospect Park',
        category: 'Medical emergency',
        severity: 'Low',
        location: 'Grand Army Plaza Entrance',
        borough: 'Brooklyn',
        lat: 40.6739,
        lng: -73.9701,
        description: 'Three marathon runners experienced dehydration; hydration and cooling provided.',
        peopleAffected: 3,
        reportedAt: hoursAgoIso(30),
        reporterName: 'Hannah Park',
        reporterContact: '555-0174',
        reporterEmail: 'public@resqnet.demo',
        status: 'Resolved',
        assignedTeamId: 'TM-07',
        dispatchedAt: hoursAgoIso(29.7),
        inProgressAt: hoursAgoIso(29.5),
        resolvedAt: hoursAgoIso(28.9),
        notes: [
          { timestamp: hoursAgoIso(28.9), author: 'Bronx Paramedic Squad 3', text: 'All three individuals stable and released.' }
        ],
        mergedReportIds: []
      },
      {
        id: 'INC-1014',
        title: 'Warehouse Roof Cracks After Tremor',
        category: 'Structural collapse',
        severity: 'High',
        location: '740 Hunts Point Ave',
        borough: 'Bronx',
        lat: 40.8152,
        lng: -73.8861,
        description: 'Load-bearing beam buckled; facility evacuated safely and temporary shoring installed.',
        peopleAffected: 15,
        reportedAt: hoursAgoIso(48),
        reporterName: 'Victor Silva',
        reporterContact: '555-0109',
        reporterEmail: 'public@resqnet.demo',
        status: 'Resolved',
        assignedTeamId: 'TM-03',
        dispatchedAt: hoursAgoIso(47.7),
        inProgressAt: hoursAgoIso(47.3),
        resolvedAt: hoursAgoIso(45.9),
        notes: [
          { timestamp: hoursAgoIso(45.9), author: 'Baxter Heavy Rescue 1', text: 'Structure stabilized and handed to city engineers.' }
        ],
        mergedReportIds: []
      },
      {
        id: 'INC-1015',
        title: 'Brush Fire Near Greenbelt Trailhead',
        category: 'Fire',
        severity: 'Low',
        location: '2000 Brielle Ave, Greenbelt',
        borough: 'Staten Island',
        lat: 40.5945,
        lng: -74.1422,
        description: 'Small dry-brush ignition near trail parking lot; contained quickly before spreading.',
        peopleAffected: 2,
        reportedAt: hoursAgoIso(52),
        reporterName: 'Chris Nolan',
        reporterContact: '555-0162',
        reporterEmail: 'public@resqnet.demo',
        status: 'Resolved',
        assignedTeamId: 'TM-06',
        dispatchedAt: hoursAgoIso(51.8),
        inProgressAt: hoursAgoIso(51.4),
        resolvedAt: hoursAgoIso(50.8),
        notes: [
          { timestamp: hoursAgoIso(50.8), author: 'Brooklyn Ladder 19', text: 'Perimeter soaked and cold.' }
        ],
        mergedReportIds: []
      },
      {
        id: 'INC-1016',
        title: 'Downed Tree Blocking Express Bus Lane',
        category: 'Other',
        severity: 'Low',
        location: 'Hylan Blvd & Midland Ave',
        borough: 'Staten Island',
        lat: 40.5736,
        lng: -74.0958,
        description: 'Large oak branch obstructing curb lane; no power lines involved.',
        peopleAffected: 2,
        reportedAt: minsAgoIso(75),
        reporterName: 'Rachel Kim',
        reporterContact: '555-0138',
        reporterEmail: 'public@resqnet.demo',
        status: 'Reported',
        assignedTeamId: null,
        dispatchedAt: null,
        inProgressAt: null,
        resolvedAt: null,
        notes: [
          { timestamp: minsAgoIso(75), author: 'Rachel Kim (citizen)', text: 'Traffic slowing southbound on Hylan Blvd.' }
        ],
        mergedReportIds: []
      },
      {
        id: 'INC-1017',
        title: 'Chemical Drum Leak at Flushing Yard',
        category: 'Explosion',
        severity: 'Critical',
        location: '126-18 Northern Blvd, Willets Point',
        borough: 'Queens',
        lat: 40.7589,
        lng: -73.8421,
        description: 'Pressurized industrial solvent drum ruptured; hazmat perimeter cleared safely.',
        peopleAffected: 19,
        reportedAt: hoursAgoIso(72),
        reporterName: 'Arjun Mehta',
        reporterContact: '555-0149',
        reporterEmail: 'public@resqnet.demo',
        status: 'Resolved',
        assignedTeamId: 'TM-04',
        dispatchedAt: hoursAgoIso(71.8),
        inProgressAt: hoursAgoIso(71.5),
        resolvedAt: hoursAgoIso(70.1),
        notes: [
          { timestamp: hoursAgoIso(70.1), author: 'Harbor Hazmat & Disaster', text: 'Container neutralized and area decontaminated.' }
        ],
        mergedReportIds: []
      },
      {
        id: 'INC-1018',
        title: 'Basement Sump Pump Failure in Harlem',
        category: 'Flood',
        severity: 'Low',
        location: '245 W 125th St',
        borough: 'Manhattan',
        lat: 40.8096,
        lng: -73.9502,
        description: 'Standing water in commercial storage cellar; utilities unaffected.',
        peopleAffected: 4,
        reportedAt: hoursAgoIso(78),
        reporterName: 'Maya Lin',
        reporterContact: '555-0142',
        reporterEmail: 'citizen@resqnet.demo',
        status: 'Resolved',
        assignedTeamId: 'TM-05',
        dispatchedAt: hoursAgoIso(77.5),
        inProgressAt: hoursAgoIso(77.0),
        resolvedAt: hoursAgoIso(76.1),
        notes: [
          { timestamp: hoursAgoIso(76.1), author: 'Queens Rapid Response', text: 'Water pumped out and building safe.' }
        ],
        mergedReportIds: []
      }
    ];

    var Priority = global.ResqPriority;
    return raw.map(function (inc) {
      var scored = Priority && typeof Priority.calculatePriorityScore === 'function'
        ? Priority.calculatePriorityScore(inc)
        : { score: 50, breakdown: {} };
      return Object.assign({}, inc, {
        priorityScore: scored.score,
        priorityBreakdown: scored.breakdown
      });
    });
  }

  function buildDemoNotifications() {
    return [
      {
        id: 'NTF-9001',
        type: 'critical',
        title: 'Critical Incident Reported: INC-1001',
        message: 'Transformer Explosion at Midtown Substation (Manhattan) — 45 people affected.',
        incidentId: 'INC-1001',
        timestamp: minsAgoIso(18),
        read: false
      },
      {
        id: 'NTF-9002',
        type: 'assignment',
        title: 'Team Dispatched: INC-1003',
        message: 'Baxter Heavy Rescue 1 assigned to Partial Scaffolding & Facade Collapse.',
        incidentId: 'INC-1003',
        timestamp: minsAgoIso(52),
        read: false
      },
      {
        id: 'NTF-9003',
        type: 'status',
        title: 'Status Updated: INC-1002',
        message: 'Metro Trauma Unit 7 marked Multi-Vehicle Pileup as In Progress.',
        incidentId: 'INC-1002',
        timestamp: minsAgoIso(24),
        read: false
      },
      {
        id: 'NTF-9004',
        type: 'resolved',
        title: 'Incident Resolved: INC-1009',
        message: 'Manhattan Engine 42 resolved Commercial Kitchen Grease Fire in Queens.',
        incidentId: 'INC-1009',
        timestamp: hoursAgoIso(4.9),
        read: true
      }
    ];
  }

  function buildDemoAuditLogs() {
    return [
      {
        id: 'AUD-8001',
        timestamp: minsAgoIso(18),
        action: 'CREATE',
        entityType: 'incident',
        entityId: 'INC-1001',
        summary: 'Reported Critical Explosion incident at W 42nd St & 8th Ave.',
        actorName: 'Maya Lin',
        actorRole: 'citizen',
        actorEmail: 'citizen@resqnet.demo'
      },
      {
        id: 'AUD-8002',
        timestamp: minsAgoIso(24),
        action: 'STATUS_UPDATE',
        entityType: 'incident',
        entityId: 'INC-1002',
        summary: 'Moved INC-1002 from Dispatched to In Progress.',
        actorName: 'Dr. Marcus Cole',
        actorRole: 'responder',
        actorEmail: 'medic@resqnet.demo'
      },
      {
        id: 'AUD-8003',
        timestamp: minsAgoIso(52),
        action: 'ASSIGN_TEAM',
        entityType: 'incident',
        entityId: 'INC-1003',
        summary: 'Assigned Baxter Heavy Rescue 1 (TM-03) to INC-1003.',
        actorName: 'Alex Mercer',
        actorRole: 'coordinator',
        actorEmail: 'coordinator@resqnet.demo'
      },
      {
        id: 'AUD-8004',
        timestamp: hoursAgoIso(4.9),
        action: 'RESOLVE',
        entityType: 'incident',
        entityId: 'INC-1009',
        summary: 'Marked INC-1009 as Resolved and freed Manhattan Engine 42.',
        actorName: 'Capt. Elena Vance',
        actorRole: 'responder',
        actorEmail: 'responder@resqnet.demo'
      }
    ];
  }

  /**
   * Seeds demo data ONLY if the app has never been initialized.
   */
  function ensureInitialized() {
    var Storage = global.ResqStorage;
    if (!Storage) return;

    var initialized = Storage.readJson(Storage.KEYS.initialized, false);
    if (initialized === true || initialized === 'true') {
      return;
    }

    seedAll();
  }

  /**
   * Writes fresh demo collections into LocalStorage.
   */
  function seedAll() {
    var Storage = global.ResqStorage;
    if (!Storage) return;

    Storage.saveAll('users', buildDemoUsers());
    Storage.saveAll('teams', buildDemoTeams());
    Storage.saveAll('incidents', buildDemoIncidents());
    Storage.saveAll('notifications', buildDemoNotifications());
    Storage.saveAll('auditLogs', buildDemoAuditLogs());
    Storage.savePreferences({
      boardView: 'table',
      lastResetAt: new Date().toISOString()
    });
    Storage.writeJson(Storage.KEYS.initialized, true);
  }

  /**
   * Resets all demo data back to the initial simulated state (keeping or clearing session cleanly).
   */
  function resetDemoData() {
    var Storage = global.ResqStorage;
    if (!Storage) return;
    var currentSession = Storage.readJson(Storage.KEYS.session, null);
    Storage.clearAll();
    seedAll();
    if (currentSession) {
      Storage.writeJson(Storage.KEYS.session, currentSession);
    }
  }

  var api = {
    ensureInitialized: ensureInitialized,
    seedAll: seedAll,
    resetDemoData: resetDemoData,
    buildDemoUsers: buildDemoUsers,
    buildDemoTeams: buildDemoTeams,
    buildDemoIncidents: buildDemoIncidents
  };

  global.ResqSeed = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : global);
