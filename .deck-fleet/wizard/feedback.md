# Feedback: wizard

CONFLICT: Production line "Este deck vive en ~/.agents/skills/wizard/how-it-works.es.html" (and EN) contained a machine path. Replaced with "vive junto a SKILL.md, en la carpeta de la skill" (lesson 16).
CONFLICT: Production cover said "Invocación: el modelo la activa sola" and listed no per-host forms. Kept as is and added a Detail topic "Cómo invocarla" with the §2.1 forms (new text).
STANDARD: The production "Cómo funciona" 4-step diagram became a Detail table (Paso, Nombre, Resultado) because the standard has no diagram class for it; "Reglas" stays one topic although its rules span several phases.
STANDARD: No skill in this repo calls `wizard` (grep), so the implicit line names no caller; the second entry route is an unattended run, which SKILL.md documents.
LESSON: Frame outputs of 5 terminal lines push the footer off a 1440x900 screen; keep `term` frames to 4 or fewer.
DOUBT: The cover example (Stripe, roll the test key) is fictional but uses the template's own Stripe stage; confirm Ely is fine with a vendor name in the example.
