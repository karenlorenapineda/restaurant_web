-- Populate the table catalog once when it is empty.
INSERT INTO "tables" ("table_number", "capacity")
SELECT defaults.table_number, defaults.capacity
FROM (VALUES
    ('M-01', 2),
    ('M-02', 2),
    ('M-03', 4),
    ('M-04', 4),
    ('M-05', 6),
    ('M-06', 8)
) AS defaults(table_number, capacity)
WHERE NOT EXISTS (SELECT 1 FROM "tables");
