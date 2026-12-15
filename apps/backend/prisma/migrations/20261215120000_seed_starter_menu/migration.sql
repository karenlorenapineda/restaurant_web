-- Seed new installations once. Keep existing accounts and menus untouched.
INSERT INTO menu_items (
    name, description, price, image_url, category_id, show_image_in_gallery
)
SELECT starter.name, starter.description, starter.price, starter.image_url,
       category.category_id, true
FROM (VALUES
    ('Jugo de mango', 'Jugo de mango servido frío.', 9000, '/images/Mango-300x300.png', 'Bebidas'),
    ('Entrada criolla', 'Bocado de la casa para compartir.', 14000, '/images/Plato04.png', 'Entrantes'),
    ('Plato especial de la casa', 'Plato principal del asadero con acompañamientos.', 46000, '/images/Plato01.png', 'Platos Principales')
) AS starter(name, description, price, image_url, category_name)
CROSS JOIN LATERAL (
    SELECT category_id
    FROM menu_categories
    WHERE lower(btrim(name)) = lower(starter.category_name)
    ORDER BY category_id
    LIMIT 1
) AS category
WHERE NOT EXISTS (SELECT 1 FROM menu_items)
  AND NOT EXISTS (SELECT 1 FROM users);
