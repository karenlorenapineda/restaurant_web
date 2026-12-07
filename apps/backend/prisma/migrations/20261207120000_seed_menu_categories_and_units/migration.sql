-- Required catalogs must exist after migrate deploy, including on a fresh volume.
-- Preserve existing IDs and customized values used by dishes, ingredients and stock.
BEGIN;

INSERT INTO menu_categories (name, description)
SELECT defaults.name, defaults.description
FROM (VALUES
 ('Entrantes', 'aperitivos y entrantes para compartir'),
 ('Platos Principales', 'Carnes, pescados, pastas y especialidades'),
 ('Bebidas', 'Refrescos, aguas, cervezas y vinos')
) AS defaults(name, description)
WHERE NOT EXISTS (
 SELECT 1 FROM menu_categories existing
 WHERE lower(btrim(existing.name)) = lower(defaults.name)
);

INSERT INTO units_of_measure (abbreviation, name, type, base_factor)
SELECT defaults.abbreviation, defaults.name, defaults.type::"UnitType", defaults.base_factor
FROM (VALUES
 ('g', 'Gramo', 'weight', 1),
 ('kg', 'Kilogramo', 'weight', 1000),
 ('ml', 'Mililitro', 'volume', 1),
 ('l', 'Litro', 'volume', 1000),
 ('ud', 'Unidad', 'count', 1),
 ('doc', 'Docena', 'count', 12)
) AS defaults(abbreviation, name, type, base_factor)
WHERE NOT EXISTS (
 SELECT 1 FROM units_of_measure existing
 WHERE lower(btrim(existing.abbreviation)) = lower(defaults.abbreviation)
);

COMMIT;
