"""Idempotent database seed data for Phase 2 demonstration.

Guarantees:
- Never duplicates robot profiles or demo projects across server restarts.
- Never overwrites user edits on already-existing records.
- Robot specifications are illustrative demonstration profiles, not certified specs.
"""

from sqlalchemy.orm import Session

from app.models import FeatureType, Project, RobotProfile, VerificationStatus, WifiStatus, Zone


DEMO_ROBOTS = [
    {
        "id": "carebot-lite",
        "name": "CareBot Lite",
        "vendor": "Aether MedRobotics",
        "category": "Hospital Delivery",
        "description": "Compact clinical courier built for narrow ward doors and quiet corridor operation. (Illustrative demo specs.)",
        "required_clearance_cm": 70.0,
        "physical_width_cm": 52.0,
        "maximum_slope_degrees": 3.0,
        "wifi_required": True,
        "footprint": "52 × 60 cm",
        "payload": "25 kg sealed bay",
        "speed": "1.1 m/s",
        "turn_radius_cm": 48.0,
        "accent": "#0EA5E9",
        "use_cases": ["Pharmacy", "Lab samples", "Linens"],
    },
    {
        "id": "cargomax-amr",
        "name": "CargoMax AMR",
        "vendor": "Titan Autonomy",
        "category": "Heavy Logistics",
        "description": "High-payload autonomous mobile robot requiring wide clearances and gentle gradients. (Illustrative demo specs.)",
        "required_clearance_cm": 95.0,
        "physical_width_cm": 78.0,
        "maximum_slope_degrees": 2.0,
        "wifi_required": True,
        "footprint": "78 × 112 cm",
        "payload": "250 kg deck",
        "speed": "1.6 m/s",
        "turn_radius_cm": 92.0,
        "accent": "#2563EB",
        "use_cases": ["Bulk supply", "Pallets", "Cart towing"],
    },
    {
        "id": "cleansweep-pro",
        "name": "CleanSweep Pro",
        "vendor": "Vektor Facility Systems",
        "category": "Autonomous Cleaning",
        "description": "Offline-capable LiDAR scrubber with onboard mapping; operates without active Wi-Fi. (Illustrative demo specs.)",
        "required_clearance_cm": 80.0,
        "physical_width_cm": 62.0,
        "maximum_slope_degrees": 4.0,
        "wifi_required": False,
        "footprint": "62 × 88 cm",
        "payload": "40 L scrubber tank",
        "speed": "0.9 m/s",
        "turn_radius_cm": 64.0,
        "accent": "#6366F1",
        "use_cases": ["Corridors", "Lobbies", "Hard floors"],
    },
]


DEMO_PROJECTS = [
    {
        "project": {
            "id": "hospital-wing-b",
            "name": "Hospital Wing B",
            "subtitle": "Delivery Pilot",
            "facility_type": "Acute Care Hospital",
            "description": (
                "Primary pharmacy-to-ward autonomous delivery corridor with a narrow ward doorway (D2), "
                "connector ramp (R1), alternate bypass corridor (C3), and an unverified Wi-Fi pocket (W1)."
            ),
            "location": "Main Clinical Campus · Building B",
            "floor_label": "Level 03 · East-West Wing",
            "area_sqm": 640.0,
            "ceiling_height_cm": 290.0,
            "assessment_code": "ASM-2026-042",
            "owner": "Elena Rostova · Facilities Ops",
            "scale": "1 px ≈ 2.2 cm",
            "blueprint_template": "hospital-wing-b",
            "floor_plan_path": "hospital_wing_b_L3_arch_rev4.svg",
        },
        "zones": [
            {
                "id": "hb-e1",
                "code": "E1",
                "name": "Main Entrance E1",
                "feature_type": FeatureType.ENTRANCE,
                "description": "Automatic sliding double glass doors with recessed threshold plate.",
                "zone_label": "Lobby Intake · South Wall",
                "x_coordinate": 150.0,
                "y_coordinate": 552.0,
                "estimated_measurement": 155.0,
                "verified_measurement": 160.0,
                "measurement_unit": "cm",
                "measurement_verified": True,
                "ai_confidence": 0.94,
                "verification_status": VerificationStatus.VERIFIED,
                "extra_properties": {
                    "threshold": {
                        "label": "Floor Threshold Lip",
                        "estimated": 0.4,
                        "verified": 0.4,
                        "unit": "cm",
                        "humanVerified": False,
                        "ruleKey": "informational",
                    }
                },
            },
            {
                "id": "hb-c1",
                "code": "C1",
                "name": "Main Corridor C1",
                "feature_type": FeatureType.CORRIDOR,
                "description": "Primary clinical transit corridor; clear wall-to-wall minus handrail projection.",
                "zone_label": "Central Spine · West-Center",
                "x_coordinate": 240.0,
                "y_coordinate": 310.0,
                "estimated_measurement": 205.0,
                "verified_measurement": 210.0,
                "measurement_unit": "cm",
                "measurement_verified": True,
                "ai_confidence": 0.91,
                "verification_status": VerificationStatus.VERIFIED,
                "extra_properties": {
                    "handrailOffset": {
                        "label": "Handrail Projection",
                        "estimated": 8,
                        "verified": None,
                        "unit": "cm",
                        "humanVerified": False,
                        "ruleKey": "informational",
                    }
                },
            },
            {
                "id": "hb-d1",
                "code": "D1",
                "name": "Doorway D1",
                "feature_type": FeatureType.DOORWAY,
                "description": "Double-action fire door with magnetic hold-open latch during pilot hours.",
                "zone_label": "Nurse Station Partition",
                "x_coordinate": 314.0,
                "y_coordinate": 300.0,
                "estimated_measurement": 108.0,
                "verified_measurement": 110.0,
                "measurement_unit": "cm",
                "measurement_verified": True,
                "ai_confidence": 0.89,
                "verification_status": VerificationStatus.VERIFIED,
                "extra_properties": {
                    "doorHeight": {
                        "label": "Frame Height",
                        "estimated": 212,
                        "verified": None,
                        "unit": "cm",
                        "humanVerified": False,
                        "ruleKey": "informational",
                    }
                },
            },
            {
                "id": "hb-d2",
                "code": "D2",
                "name": "Doorway D2",
                "feature_type": FeatureType.DOORWAY,
                "description": "Narrow single-leaf ward door. Confirmed pinch point for wide AMR platforms.",
                "zone_label": "Ward B-12 Access",
                "x_coordinate": 560.0,
                "y_coordinate": 200.0,
                "estimated_measurement": 84.0,
                "verified_measurement": 80.0,
                "measurement_unit": "cm",
                "measurement_verified": True,
                "ai_confidence": 0.82,
                "verification_status": VerificationStatus.VERIFIED,
                "extra_properties": {
                    "swingClearance": {
                        "label": "Arc Swing Clearance",
                        "estimated": 92,
                        "verified": 90,
                        "unit": "cm",
                        "humanVerified": False,
                        "ruleKey": "informational",
                    }
                },
            },
            {
                "id": "hb-c3",
                "code": "C3",
                "name": "Alternate Corridor C3",
                "feature_type": FeatureType.CORRIDOR,
                "description": "Secondary bypass path avoiding D2 pinch point; connects central spine to east wing.",
                "zone_label": "South Bypass Loop",
                "x_coordinate": 416.0,
                "y_coordinate": 374.0,
                "estimated_measurement": 132.0,
                "verified_measurement": 135.0,
                "measurement_unit": "cm",
                "measurement_verified": True,
                "ai_confidence": 0.88,
                "verification_status": VerificationStatus.VERIFIED,
                "extra_properties": {},
            },
            {
                "id": "hb-r1",
                "code": "R1",
                "name": "Ramp R1",
                "feature_type": FeatureType.RAMP,
                "description": "Structural slab elevation change between central spine and Step-Down Bay.",
                "zone_label": "East Connector Transition",
                "x_coordinate": 696.0,
                "y_coordinate": 310.0,
                "measurement_unit": "°",
                "estimated_slope": 2.2,
                "verified_slope": 2.5,
                "slope_verified": True,
                "ai_confidence": 0.77,
                "verification_status": VerificationStatus.VERIFIED,
                "extra_properties": {
                    "surfaceGrip": {
                        "label": "Surface Coefficient",
                        "estimated": 0.65,
                        "verified": None,
                        "unit": "μ",
                        "humanVerified": False,
                        "ruleKey": "informational",
                    }
                },
            },
            {
                "id": "hb-w1",
                "code": "W1",
                "name": "Wi-Fi Zone W1",
                "feature_type": FeatureType.WIFI_ZONE,
                "description": "Lead-lined adjacent imaging wall may attenuate 5 GHz roaming handoff. Field walk required.",
                "zone_label": "Step-Down Bay · East Wing",
                "x_coordinate": 880.0,
                "y_coordinate": 195.0,
                "measurement_unit": "state",
                "wifi_status": WifiStatus.UNKNOWN,
                "wifi_verified": False,
                "ai_confidence": 0.45,
                "verification_status": VerificationStatus.UNVERIFIED,
                "extra_properties": {
                    "rssi": {
                        "label": "Signal Floor (Est.)",
                        "estimated": -68,
                        "verified": None,
                        "unit": "dBm",
                        "humanVerified": False,
                        "ruleKey": "informational",
                    }
                },
            },
        ],
    },
    {
        "project": {
            "id": "warehouse-zone-a",
            "name": "Warehouse Zone A",
            "subtitle": "Logistics Bay",
            "facility_type": "Industrial Distribution Center",
            "description": (
                "High-bay fulfillment aisle with a narrow dock partition doorway, pallet staging obstacle, "
                "steeper dock apron ramp, unverified cold-room Wi-Fi zone, and wide forklift bypass route."
            ),
            "location": "North Distribution Park · Bay A",
            "floor_label": "Ground Bay · Sector A1–A4",
            "area_sqm": 1120.0,
            "ceiling_height_cm": 680.0,
            "assessment_code": "ASM-2026-047",
            "owner": "Marcus Vance · Site Engineering",
            "scale": "1 px ≈ 3.4 cm",
            "blueprint_template": "warehouse-zone-a",
            "floor_plan_path": "wh_zone_a_bay_layout_v2.dxf",
        },
        "zones": [
            {
                "id": "wh-le1",
                "code": "LE1",
                "name": "Loading Entrance LE1",
                "feature_type": FeatureType.ENTRANCE,
                "description": "Motorized high-speed vinyl strip door.",
                "zone_label": "Dock 04 Roll-Up Entry",
                "x_coordinate": 210.0,
                "y_coordinate": 298.0,
                "estimated_measurement": 235.0,
                "verified_measurement": 240.0,
                "measurement_unit": "cm",
                "measurement_verified": True,
                "ai_confidence": 0.96,
                "verification_status": VerificationStatus.VERIFIED,
                "extra_properties": {},
            },
            {
                "id": "wh-a1",
                "code": "A1",
                "name": "Main Aisle A1",
                "feature_type": FeatureType.CORRIDOR,
                "description": "Painted high-visibility forklift & AMR shared lane.",
                "zone_label": "Central Transit Lane",
                "x_coordinate": 274.0,
                "y_coordinate": 248.0,
                "estimated_measurement": 185.0,
                "verified_measurement": 190.0,
                "measurement_unit": "cm",
                "measurement_verified": True,
                "ai_confidence": 0.92,
                "verification_status": VerificationStatus.VERIFIED,
                "extra_properties": {},
            },
            {
                "id": "wh-obs1",
                "code": "OBS1",
                "name": "Pallet Obstacle OBS1",
                "feature_type": FeatureType.OBSTACLE,
                "description": "Temporary wrap-staged pallets narrowing passable lane to ~75 cm.",
                "zone_label": "Main Aisle A1 Staging",
                "x_coordinate": 358.0,
                "y_coordinate": 292.0,
                "estimated_measurement": 78.0,
                "verified_measurement": 75.0,
                "measurement_unit": "cm",
                "measurement_verified": True,
                "ai_confidence": 0.81,
                "verification_status": VerificationStatus.VERIFIED,
                "extra_properties": {},
            },
            {
                "id": "wh-r2",
                "code": "R2",
                "name": "Dock Ramp R2",
                "feature_type": FeatureType.RAMP,
                "description": "Steel diamond-plate dock ramp leading toward Pack & Sort.",
                "zone_label": "Apron Transition Grade",
                "x_coordinate": 492.0,
                "y_coordinate": 264.0,
                "measurement_unit": "°",
                "estimated_slope": 2.9,
                "verified_slope": 3.2,
                "slope_verified": True,
                "ai_confidence": 0.74,
                "verification_status": VerificationStatus.VERIFIED,
                "extra_properties": {},
            },
            {
                "id": "wh-d4",
                "code": "D4",
                "name": "Narrow Doorway D4",
                "feature_type": FeatureType.DOORWAY,
                "description": "Tight steel frame opening into sort conveyor zone.",
                "zone_label": "Pack & Sort Partition",
                "x_coordinate": 612.0,
                "y_coordinate": 246.0,
                "estimated_measurement": 92.0,
                "verified_measurement": 88.0,
                "measurement_unit": "cm",
                "measurement_verified": True,
                "ai_confidence": 0.86,
                "verification_status": VerificationStatus.VERIFIED,
                "extra_properties": {},
            },
            {
                "id": "wh-a2",
                "code": "A2",
                "name": "Alternate Route A2",
                "feature_type": FeatureType.CORRIDOR,
                "description": "Flat alternate corridor free of dock ramp and temporary pallet staging.",
                "zone_label": "South Bypass Lane",
                "x_coordinate": 416.0,
                "y_coordinate": 360.0,
                "estimated_measurement": 162.0,
                "verified_measurement": 165.0,
                "measurement_unit": "cm",
                "measurement_verified": True,
                "ai_confidence": 0.90,
                "verification_status": VerificationStatus.VERIFIED,
                "extra_properties": {},
            },
            {
                "id": "wh-w2",
                "code": "W2",
                "name": "Wi-Fi Zone W2",
                "feature_type": FeatureType.WIFI_ZONE,
                "description": "Metal-clad thermal panels frequently drop 2.4/5 GHz coverage.",
                "zone_label": "Cold Staging Enclosure",
                "x_coordinate": 888.0,
                "y_coordinate": 192.0,
                "measurement_unit": "state",
                "wifi_status": WifiStatus.UNKNOWN,
                "wifi_verified": False,
                "ai_confidence": 0.41,
                "verification_status": VerificationStatus.UNVERIFIED,
                "extra_properties": {},
            },
        ],
    },
]


def seed_demo_data(db: Session) -> dict[str, int]:
    """Safely seed robot profiles and sample facilities without duplicating or overwriting user data."""
    created_robots = 0
    created_projects = 0
    created_zones = 0

    for robot_data in DEMO_ROBOTS:
        existing = db.query(RobotProfile).filter(
            (RobotProfile.id == robot_data["id"]) | (RobotProfile.name == robot_data["name"])
        ).first()
        if not existing:
            db.add(RobotProfile(**robot_data))
            created_robots += 1

    # Only seed sample demo projects on an empty database so restarts never duplicate
    # or overwrite/resurrect user-managed projects.
    if db.query(Project).count() == 0:
        for entry in DEMO_PROJECTS:
            proj_data = entry["project"]
            project = Project(**proj_data)
            db.add(project)
            db.flush()
            created_projects += 1

            for z_data in entry["zones"]:
                norm_x = round(max(0.0, min(1.0, z_data["x_coordinate"] / 1000.0)), 6)
                norm_y = round(max(0.0, min(1.0, z_data["y_coordinate"] / 620.0)), 6)
                db.add(Zone(project_id=project.id, norm_x=norm_x, norm_y=norm_y, **z_data))
                created_zones += 1

    if created_robots or created_projects or created_zones:
        db.commit()

    return {
        "robots_created": created_robots,
        "projects_created": created_projects,
        "zones_created": created_zones,
    }
