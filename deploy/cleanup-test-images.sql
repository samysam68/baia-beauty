-- Supprime les photos de démonstration (Unsplash, Wikimedia) des produits, puis remet l'image grise BAÏA aux produits sans image.
DELETE FROM product_images WHERE url LIKE '%unsplash%' OR url LIKE '%wikimedia%';
INSERT INTO product_images (product_id, url, alt, sort_order, is_main)
SELECT p.id, '/brand/placeholder.png', LEFT(p.name, 190), 0, 1 FROM products p WHERE NOT EXISTS (SELECT 1 FROM product_images i WHERE i.product_id = p.id);
