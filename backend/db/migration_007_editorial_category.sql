-- Éditorial : rubriques « Espace Inspiration » (marque du mois, tutoriels, tendances, guides d'achat)
ALTER TABLE editorial_posts ADD COLUMN category ENUM('brand','tutorial','trend','guide') NOT NULL DEFAULT 'tutorial' AFTER slug;
