-- Essential reference data, recreated by migrate deploy on a fresh database.
-- Preserve existing positions, their IDs and descriptions; never assign permissions.
INSERT INTO employee_positions (position_name, description)
SELECT defaults.name, defaults.description
FROM (VALUES
 ('Administrador', 'Administración del restaurante'),
 ('Chef Ejecutivo', 'Responsable de la preparación y control de cocina'),
 ('Jefe de Sala', 'Supervisión del servicio a comensales'),
 ('Mesero', 'Servicio en mesas y entrega de comandas'),
 ('Bartender', 'Elaboración de bebidas y gestión de barra'),
 ('Cajero', 'Cobro de facturas y arqueo de caja')
) AS defaults(name, description)
WHERE NOT EXISTS (
 SELECT 1 FROM employee_positions existing
 WHERE lower(btrim(existing.position_name)) = lower(defaults.name)
);
