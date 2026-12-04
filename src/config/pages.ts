/**
 * pages — the plan's DESIGNED public pages as data: ONE spec per page (`orchestrator/pagespec.py`), generated
 * from plan + structure. Its parts are in the plural (sources with their role, creates, selections,
 * counters, previews, extras); `src/config/entries.ts` and `src/config/lists.ts` are VIEWS of it.
 */
import type { PageSpec } from '@/lib/journey/pageSpec';

/** slug → the page's spec. Empty when the plan has no designed page shape. */
export const PAGES: Record<string, PageSpec> = {
  "helfer-anmelden": {
    "slug": "helfer-anmelden",
    "shape": "entry",
    "frame": {
      "link": null
    },
    "sources": [
      {
        "role": "subject",
        "entity": "schichten",
        "parentRef": null,
        "mode": "all",
        "conditions": [],
        "maxRecords": null,
        "title": "bezeichnung",
        "body": [
          "ende",
          "benoetigte_helfer",
          "verfuegbare_parkplaetze"
        ],
        "scopedByDoor": false
      },
      {
        "role": "entries",
        "entity": "helferanmeldungen",
        "columns": [
          "status",
          "parkplatz_erhalten"
        ],
        "by": "shown",
        "ref": "schicht"
      }
    ],
    "creates": [
      {
        "role": "main",
        "entity": "helferanmeldungen",
        "fields": [
          {
            "key": "vorname",
            "required": true
          },
          {
            "key": "nachname",
            "required": true
          },
          {
            "key": "handy",
            "required": true
          },
          {
            "key": "email",
            "required": true
          },
          {
            "key": "parkplatz_benoetigt",
            "required": false
          }
        ],
        "systemFields": [],
        "deviceFields": [],
        "keyField": "anmeldekennung",
        "linkRef": null,
        "shownRef": "schicht",
        "ownRef": {
          "field": "fruehere_anmeldung",
          "entity": "helferanmeldungen"
        }
      }
    ],
    "selections": [
      {
        "kind": "one",
        "field": "schicht",
        "source": "schichten"
      }
    ],
    "counters": [],
    "previews": [],
    "extras": [],
    "reads": {
      "schichten": [
        "benoetigte_helfer"
      ],
      "helferanmeldungen": [
        "schicht"
      ]
    },
    "choices": [
      {
        "id": "helfer-plaetze-warteliste",
        "on": {
          "part": "main",
          "field": "schicht"
        },
        "source": {
          "kind": "shown"
        },
        "taken": {
          "entity": "helferanmeldungen",
          "per": "schicht",
          "keys": [],
          "free": null,
          "skip": {
            "field": "status",
            "value": "warteliste"
          }
        },
        "max": {
          "each": null,
          "stock": {
            "field": "benoetigte_helfer",
            "mode": "count",
            "quantity": null,
            "waitlist": {
              "field": "status",
              "value": "warteliste"
            }
          },
          "perSend": null
        }
      }
    ]
  }
};
