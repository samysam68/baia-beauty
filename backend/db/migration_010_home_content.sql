-- Contenu modifiable de la page d'accueil (textes, image du concept, avantages, pied de page, animations).
-- Une seule ligne (id = 1) : document JSON ; les champs vides retombent sur les textes par défaut du site.
CREATE TABLE IF NOT EXISTS site_content (
  id         TINYINT UNSIGNED NOT NULL,
  data       MEDIUMTEXT NOT NULL,
  updated_at DATETIME   NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
