-- Lince joins the covered districts
INSERT INTO "districts" ("slug", "name") VALUES ('lince', 'Lince')
ON CONFLICT DO NOTHING;
