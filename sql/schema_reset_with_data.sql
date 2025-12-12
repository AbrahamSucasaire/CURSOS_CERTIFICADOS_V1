-- ============================================================================
-- Willycode Next - Script maestro: recrear esquema y poblar datos reales
-- --------------------------------------------------------------------------
-- ADVERTENCIAS IMPORTANTES:
--   1) Este script eliminará TODAS las tablas y datos existentes.
--   2) Respáldalo todo (mysqldump) y pruébalo primero en un entorno de staging.
--   3) Asegúrate de ejecutar el archivo completo sin interrumpirlo.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 0) Limpieza inicial: desactivar claves foráneas y eliminar tablas previas
-- ---------------------------------------------------------------------------
SET FOREIGN_KEY_CHECKS = 0;

DROP TABLE IF EXISTS `_prisma_migrations`;
DROP TABLE IF EXISTS Certificate;
DROP TABLE IF EXISTS CourseEnrollment;
DROP TABLE IF EXISTS CourseSection;
DROP TABLE IF EXISTS Course;
DROP TABLE IF EXISTS Instructor;
DROP TABLE IF EXISTS CategorySummary;
DROP TABLE IF EXISTS users;

DROP TABLE IF EXISTS `certificate`;
DROP TABLE IF EXISTS `courseenrollment`;
DROP TABLE IF EXISTS `coursesection`;
DROP TABLE IF EXISTS `course`;
DROP TABLE IF EXISTS `instructor`;
DROP TABLE IF EXISTS `categorysummary`;
DROP TABLE IF EXISTS `users`;

SET FOREIGN_KEY_CHECKS = 1;

-- ---------------------------------------------------------------------------
-- 1) Tabla de usuarios
-- ---------------------------------------------------------------------------
CREATE TABLE users (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(191) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('admin', 'instructor', 'student') NOT NULL DEFAULT 'admin',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- 2) Tabla CategorySummary (resumen de categorías)
-- ---------------------------------------------------------------------------
CREATE TABLE CategorySummary (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(120) NOT NULL,
  `count` INT UNSIGNED NOT NULL DEFAULT 0,
  createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uniq_category_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- 3) Tabla Instructor
-- ---------------------------------------------------------------------------
CREATE TABLE Instructor (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(191) NOT NULL,
  bio TEXT NOT NULL,
  experience JSON NOT NULL,
  photo VARCHAR(191) NULL,
  createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uniq_instructor_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- 4) Tabla Course (cursos)
-- ---------------------------------------------------------------------------
CREATE TABLE Course (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  slug VARCHAR(191) NOT NULL,
  title VARCHAR(191) NOT NULL,
  category VARCHAR(120) NOT NULL,
  categoryId INT UNSIGNED NULL,
  description TEXT NOT NULL,
  level ENUM('BEGINNER', 'INTERMEDIATE', 'ADVANCED') NOT NULL DEFAULT 'BEGINNER',
  students INT UNSIGNED NOT NULL DEFAULT 0,
  rating DECIMAL(3,2) NOT NULL DEFAULT 0.00,
  color VARCHAR(64) NOT NULL,
  icon VARCHAR(64) NOT NULL,
  instructorId INT UNSIGNED NOT NULL,
  price DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  duration VARCHAR(64) NOT NULL,
  scheduledAt DATETIME NULL,
  revenue DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  status ENUM('ACTIVE', 'DRAFT', 'ARCHIVED') NOT NULL DEFAULT 'DRAFT',
  createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uniq_course_slug (slug),
  KEY idx_course_categoryId (categoryId),
  KEY idx_course_instructor (instructorId),
  KEY idx_course_createdAt (createdAt),
  CONSTRAINT fk_course_category FOREIGN KEY (categoryId)
    REFERENCES CategorySummary(id)
    ON DELETE SET NULL
    ON UPDATE CASCADE,
  CONSTRAINT fk_course_instructor FOREIGN KEY (instructorId)
    REFERENCES Instructor(id)
    ON DELETE RESTRICT
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- 5) Tabla CourseSection (secciones de los cursos)
-- ---------------------------------------------------------------------------
CREATE TABLE CourseSection (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(191) NOT NULL,
  lessons INT UNSIGNED NOT NULL DEFAULT 0,
  `order` INT UNSIGNED NOT NULL DEFAULT 1,
  courseId INT UNSIGNED NOT NULL,
  createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_course_section_course (courseId),
  CONSTRAINT fk_course_section_course FOREIGN KEY (courseId)
    REFERENCES Course(id)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- 5) Tabla CourseEnrollment (inscripciones)
-- ---------------------------------------------------------------------------
CREATE TABLE CourseEnrollment (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  courseId INT UNSIGNED NOT NULL,
  dni VARCHAR(32) NOT NULL,
  participantType VARCHAR(64) NOT NULL,
  origin VARCHAR(64) NOT NULL,
  groupType VARCHAR(64) NOT NULL,
  paternalLastName VARCHAR(128) NOT NULL,
  maternalLastName VARCHAR(128) NOT NULL,
  firstNames VARCHAR(128) NOT NULL,
  studentName VARCHAR(191) NOT NULL,
  email VARCHAR(191) NOT NULL,
  phone VARCHAR(32) NOT NULL,
  hasPaid TINYINT(1) NOT NULL DEFAULT 0,
  enrolledAt DATE NOT NULL,
  progress TINYINT UNSIGNED NOT NULL DEFAULT 0,
  createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_course_enrollment_course (courseId),
  KEY idx_course_enrollment_dni (dni),
  KEY idx_course_enrollment_email (email),
  UNIQUE KEY uniq_course_enrollment (courseId, dni),
  CONSTRAINT fk_course_enrollment_course FOREIGN KEY (courseId)
    REFERENCES Course(id)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- 6) Tabla Certificate (certificados emitidos)
-- ---------------------------------------------------------------------------
CREATE TABLE Certificate (
  id CHAR(36) NOT NULL,
  studentName VARCHAR(191) NOT NULL,
  dni VARCHAR(32) NOT NULL,
  courseName VARCHAR(191) NOT NULL,
  completionDate DATE NOT NULL,
  certificateNumber VARCHAR(64) NOT NULL UNIQUE,
  status ENUM('VERIFIED', 'PENDING', 'INVALID') NOT NULL DEFAULT 'PENDING',
  courseId INT UNSIGNED NOT NULL,
  createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_certificate_dni (dni),
  KEY idx_certificate_course (courseId),
  CONSTRAINT fk_certificate_course FOREIGN KEY (courseId)
    REFERENCES Course(id)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 7) Inserción de datos reales (adaptados al español)
-- ============================================================================

-- 8.1) Usuarios
INSERT INTO users (id, name, email, password_hash, role, created_at, updated_at) VALUES
  (1, 'Admin Principal', 'admin@admin.com', '$2b$10$ziG4jOITIHbz4dqALGOLGucppfXS2kHYL1kDoconYmcdL79DxG.wq', 'admin', '2025-11-17 00:29:11', '2025-11-17 00:29:11'),
  (2, 'Admin Willy', 'willy@admin.com', '$2b$10$hXzdkXcwZ2Xk8YSak8/SpuaubgZBKly/RtAT9olWahd0qZNe/94WS', 'admin', '2025-11-17 01:50:06', '2025-11-17 01:50:06');

-- 8.2) Instructores
INSERT INTO Instructor (id, name, bio, experience, photo, createdAt, updatedAt) VALUES
  (1, 'Juan Smith', 'Desarrollador full-stack especializado en aplicaciones web de alto rendimiento.',
   JSON_ARRAY(
     'Más de 10 años desarrollando soluciones web para empresas Fortune 500',
     'Especialista en JavaScript, React y Node.js',
     'Mentor de comunidades de desarrollo en Latinoamérica'
   ),
   NULL, NOW(), NOW()),
  (2, 'Sara Johnson', 'Diseñadora de experiencia de usuario enfocada en productos digitales inclusivos.',
   JSON_ARRAY(
     'Lideró equipos de diseño en startups tecnológicas durante 8 años',
     'Certificada en investigación de usuarios y accesibilidad',
     'Ponente habitual en conferencias de UX internacionales'
   ),
   NULL, NOW(), NOW()),
  (3, 'Miguel Chen', 'Analista de datos senior con trayectoria en consultoría y ciencia de datos.',
   JSON_ARRAY(
     'Experto en analítica empresarial para retail y finanzas',
     'Amplia experiencia con Python, SQL y herramientas de BI',
     'Ha capacitado a más de 2,000 profesionales en data analytics'
   ),
   NULL, NOW(), NOW()),
  (4, 'Emma Davis', 'Ingeniera especializada en arquitectura avanzada de aplicaciones React.',
   JSON_ARRAY(
     'Architect en proyectos de escalabilidad para plataformas SaaS',
     'Consultora en optimización de rendimiento de interfaces',
     'Autora de artículos técnicos sobre patrones de React'
   ),
   NULL, NOW(), NOW()),
  (5, 'Laura Martínez', 'Líder de producto con experiencia lanzando soluciones digitales globales.',
   JSON_ARRAY(
     'Dirigió equipos multidisciplinarios en empresas de tecnología',
     'Especialista en OKRs, roadmaps y validación de mercado',
     'Mentora de emprendedores en incubadoras latinoamericanas'
   ),
   NULL, NOW(), NOW()),
  (6, 'Daniel Torres', 'Desarrollador móvil enfocado en experiencias nativas y multiplataforma.',
   JSON_ARRAY(
     'Ha publicado más de 15 aplicaciones en App Store y Google Play',
     'Experto en Flutter, React Native y Swift',
     'Facilitador en bootcamps de desarrollo móvil'
   ),
   NULL, NOW(), NOW()),
  (7, 'Olivia Hernández', 'Especialista en computación en la nube con certificaciones AWS y Azure.',
   JSON_ARRAY(
     'Consultora para migraciones cloud en empresas globales',
     'Certificada AWS Solutions Architect y Azure Administrator',
     'Docente en programas universitarios de tecnología cloud'
   ),
   NULL, NOW(), NOW()),
  (8, 'Sofía Lee', 'Científica de datos enfocada en machine learning aplicado.',
   JSON_ARRAY(
     'Lideró proyectos de ML para inteligencia empresarial',
     'Investigadora invitada en conferencias de IA',
     'Creadora de frameworks educativos de machine learning'
   ),
   NULL, NOW(), NOW());

-- 8.3) Categorías (traducción al español)
INSERT INTO CategorySummary (id, name, `count`, createdAt, updatedAt) VALUES
  (1, 'Desarrollo Web', 0, NOW(), NOW()),
  (2, 'Diseño', 0, NOW(), NOW()),
  (3, 'Negocios', 0, NOW(), NOW()),
  (4, 'Analítica de Datos', 0, NOW(), NOW()),
  (5, 'Desarrollo Móvil', 0, NOW(), NOW()),
  (6, 'Computación en la Nube', 0, NOW(), NOW()),
  (7, 'Inteligencia Artificial', 0, NOW(), NOW()),
  (8, 'Nube', 0, NOW(), NOW());

-- 8.4) Cursos (slugs originales, contenido en español)
INSERT INTO Course (
  id, slug, title, category, categoryId, description, level, students, rating, color, icon, flyer,
  instructorId, price, duration, scheduledAt, revenue, status, createdAt, updatedAt
) VALUES
  (1, 'web-development-fundamentals', 'Fundamentos de Desarrollo Web', 'Desarrollo Web', 1,
   'Aprende HTML, CSS y JavaScript para crear sitios web modernos desde cero.',
   'BEGINNER', 12500, 4.80, 'bg-blue-500', 'code', NULL, 1, 99.99, '12 semanas', '2024-02-05 14:00:00', 125000.00,
   'ACTIVE', '2024-01-15 00:00:00', '2025-11-17 04:53:49'),
  (2, 'ui-ux-design-masterclass', 'Masterclass de Diseño UI/UX', 'Diseño', 2,
   'Domina los principios de diseño y crea interfaces de usuario atractivas.',
   'INTERMEDIATE', 8300, 4.90, 'bg-orange-500', 'palette', NULL, 2, 129.99, '10 semanas', '2024-02-20 18:30:00', 83000.00,
   'ACTIVE', '2024-02-10 00:00:00', '2025-11-19 08:55:15'),
  (3, 'data-analytics-essentials', 'Esenciales de Analítica de Datos', 'Analítica de Datos', 4,
   'Descubre insights accionables con herramientas líderes de la industria.',
   'INTERMEDIATE', 6200, 4.70, 'bg-green-500', 'bar-chart-3', NULL, 3, 149.99, '14 semanas', '2024-03-01 09:00:00', 62000.00,
   'ACTIVE', '2024-01-20 00:00:00', '2025-11-17 04:53:49'),
  (4, 'advanced-react-patterns', 'Patrones Avanzados de React', 'Desarrollo Web', 1,
   'Profundiza en conceptos avanzados de React y aplica mejores prácticas.',
   'ADVANCED', 4100, 4.90, 'bg-pink-500', 'code', NULL, 4, 159.99, '8 semanas', '2024-03-20 11:00:00', 41000.00,
   'DRAFT', '2024-03-05 00:00:00', '2025-11-18 09:28:47'),
  (5, 'product-management', 'Gestión de Producto', 'Negocios', 3,
   'Aprende a liderar equipos de producto y a lanzar soluciones exitosas.',
   'BEGINNER', 7800, 4.80, 'bg-purple-600', 'users', NULL, 5, 119.99, '9 semanas', '2024-04-05 16:00:00', 78000.00,
   'ACTIVE', '2024-01-25 00:00:00', '2025-11-18 09:33:34'),
  (6, 'mobile-app-development', 'Desarrollo de Apps Móviles', 'Desarrollo Móvil', 5,
   'Crea aplicaciones nativas y multiplataforma listas para producción.',
   'INTERMEDIATE', 5600, 4.60, 'bg-cyan-500', 'code', NULL, 6, 139.99, '11 semanas', '2024-04-15 19:30:00', 56000.00,
   'ACTIVE', '2024-02-18 00:00:00', '2025-11-17 04:53:49'),
  (7, 'cloud-computing-basics', 'Fundamentos de Computación en la Nube', 'Computación en la Nube', 6,
   'Iníciate con AWS, Azure y Google Cloud Platform desde cero.',
   'BEGINNER', 3900, 4.70, 'bg-indigo-500', 'book-open', NULL, 7, 109.99, '8 semanas', '2024-04-25 13:00:00', 39000.00,
   'ACTIVE', '2024-01-30 00:00:00', '2025-11-17 04:53:49'),
  (8, 'machine-learning-fundamentals', 'Fundamentos de Machine Learning', 'Inteligencia Artificial', 7,
   'Introducción a los algoritmos de ML y a sus aplicaciones prácticas.',
   'ADVANCED', 2800, 4.90, 'bg-red-500', 'bar-chart-3', NULL, 8, 189.99, '16 semanas', '2024-05-10 10:00:00', 28000.00,
   'ACTIVE', '2024-02-05 00:00:00', '2025-11-17 04:53:49');

-- 8.5) Secciones de los cursos (ordenadas y traducidas)
INSERT INTO CourseSection (
  id, name, lessons, `order`, courseId, createdAt, updatedAt
) VALUES
  (1, 'Introducción al Desarrollo Web', 5, 1, 1, '2025-11-17 00:57:56', '2025-11-17 00:57:56'),
  (2, 'Fundamentos de HTML', 8, 2, 1, '2025-11-17 00:57:56', '2025-11-17 00:57:56'),
  (3, 'Estilos con CSS', 10, 3, 1, '2025-11-17 00:57:56', '2025-11-17 00:57:56'),
  (4, 'Fundamentos de JavaScript', 15, 4, 1, '2025-11-17 00:57:56', '2025-11-17 00:57:56'),
  (5, 'Construye tu Primer Sitio', 6, 5, 1, '2025-11-17 00:57:56', '2025-11-17 00:57:56'),
  (6, 'Fundamentos del Diseño', 6, 1, 2, '2025-11-17 00:57:56', '2025-11-17 00:57:56'),
  (7, 'Investigación de Usuarios', 7, 2, 2, '2025-11-17 00:57:56', '2025-11-17 00:57:56'),
  (8, 'Wireframes y Prototipado', 8, 3, 2, '2025-11-17 00:57:56', '2025-11-17 00:57:56'),
  (9, 'Diseño Visual', 6, 4, 2, '2025-11-17 00:57:56', '2025-11-17 00:57:56'),
  (10, 'Introducción a la Analítica', 5, 1, 3, '2025-11-17 00:57:56', '2025-11-17 00:57:56'),
  (11, 'Preparación de Datos', 6, 2, 3, '2025-11-17 00:57:56', '2025-11-17 00:57:56'),
  (12, 'Visualización de Datos', 7, 3, 3, '2025-11-17 00:57:56', '2025-11-17 00:57:56'),
  (13, 'Casos de Estudio', 4, 4, 3, '2025-11-17 00:57:56', '2025-11-17 00:57:56'),
  (14, 'Arquitectura React', 6, 1, 4, '2025-11-17 00:57:56', '2025-11-17 00:57:56'),
  (15, 'Optimización de Rendimiento', 5, 2, 4, '2025-11-17 00:57:56', '2025-11-17 00:57:56'),
  (16, 'Patrones Avanzados', 7, 3, 4, '2025-11-17 00:57:56', '2025-11-17 00:57:56'),
  (17, 'Estrategia de Producto', 5, 1, 5, '2025-11-17 00:57:56', '2025-11-17 00:57:56'),
  (18, 'Roadmapping', 4, 2, 5, '2025-11-17 00:57:56', '2025-11-17 00:57:56'),
  (19, 'Go-to-Market', 6, 3, 5, '2025-11-17 00:57:56', '2025-11-17 00:57:56'),
  (20, 'Fundamentos del Desarrollo Móvil', 5, 1, 6, '2025-11-17 00:57:56', '2025-11-17 00:57:56'),
  (21, 'Herramientas Multiplataforma', 6, 2, 6, '2025-11-17 00:57:56', '2025-11-17 00:57:56'),
  (22, 'Despliegue Móvil', 4, 3, 6, '2025-11-17 00:57:56', '2025-11-17 00:57:56'),
  (23, 'Fundamentos de la Nube', 5, 1, 7, '2025-11-17 00:57:56', '2025-11-17 00:57:56'),
  (24, 'Bases de AWS', 6, 2, 7, '2025-11-17 00:57:56', '2025-11-17 00:57:56'),
  (25, 'Conceptos Esenciales de Azure', 5, 3, 7, '2025-11-17 00:57:56', '2025-11-17 00:57:56'),
  (26, 'Introducción al Machine Learning', 5, 1, 8, '2025-11-17 00:57:56', '2025-11-17 00:57:56'),
  (27, 'Aprendizaje Supervisado', 6, 2, 8, '2025-11-17 00:57:56', '2025-11-17 00:57:56'),
  (28, 'Aprendizaje No Supervisado', 6, 3, 8, '2025-11-17 00:57:56', '2025-11-17 00:57:56');

-- 8.6) Inscripciones (CourseEnrollment) con nombres corregidos
INSERT INTO CourseEnrollment (
  id,
  courseId,
  dni,
  participantType,
  origin,
  groupType,
  paternalLastName,
  maternalLastName,
  firstNames,
  studentName,
  email,
  phone,
  enrolledAt,
  progress,
  createdAt,
  updatedAt
) VALUES
  (
    1,
    1,
    '72154869',
    'ALUMNO DE PREGRADO',
    'JULIACA',
    'ESTUDIANTES',
    'Gómez',
    'Santos',
    'Carla',
    'Carla Gómez Santos',
    'carla.gomez@example.com',
    '987654321',
    1,
    '2024-01-12',
    68,
    '2025-11-17 01:41:19',
    '2025-11-17 01:41:19'
  ),
  (
    2,
    1,
    '70891534',
    'ALUMNO EGRESADO',
    'PUNO',
    'ESTUDIANTES',
    'Torres',
    'Valdez',
    'Miguel Ángel',
    'Miguel Ángel Torres Valdez',
    'miguel.torres@example.com',
    '965432198',
    1,
    '2024-02-03',
    42,
    '2025-11-17 01:41:19',
    '2025-11-17 01:41:19'
  ),
  (
    3,
    2,
    '60481257',
    'ALUMNO DE MAESTRIA',
    'AREQUIPA',
    'ESTUDIANTES',
    'Rivas',
    'Morales',
    'Laura Daniela',
    'Laura Daniela Rivas Morales',
    'laura.rivas@example.com',
    '954321789',
    0,
    '2024-01-28',
    87,
    '2025-11-17 01:41:19',
    '2025-11-17 01:41:19'
  ),
  (
    4,
    3,
    '78654321',
    'DOCENTE NOMBRADO',
    'CUZCO',
    'DOCENTES',
    'Molina',
    'Quispe',
    'Andrés Felipe',
    'Andrés Felipe Molina Quispe',
    'andres.molina@example.com',
    '912345678',
    0,
    '2024-03-05',
    24,
    '2025-11-17 01:41:19',
    '2025-11-17 01:41:19'
  ),
  (
    5,
    4,
    '73219854',
    'PERSONAL ADMINISTRATIVO',
    'LIMA',
    'PROFESIONALES',
    'Suárez',
    'Paredes',
    'Gabriela Antonia',
    'Gabriela Antonia Suárez Paredes',
    'gabriela.suarez@example.com',
    '901234567',
    1,
    '2024-03-14',
    12,
    '2025-11-17 01:41:19',
    '2025-11-17 01:41:19'
  );

-- 8.7) Certificados emitidos
INSERT INTO Certificate (
  id, studentName, dni, courseName, completionDate, certificateNumber, status,
  courseId, createdAt, updatedAt
) VALUES
  ('cmi2o6b6n0000w59ks4k7q6bt', 'Juan García', '12345678', 'Fundamentos de Desarrollo Web', '2024-03-15', 'CERT-2024-001', 'VERIFIED', 1, '2025-11-17 04:53:49.727', '2025-11-17 00:57:56'),
  ('cmi2o6b6u0001w59kc7qj2xqm', 'María López', '87654321', 'Masterclass de Diseño UI/UX', '2024-02-20', 'CERT-2024-002', 'VERIFIED', 2, '2025-11-17 04:53:49.735', '2025-11-17 00:57:56'),
  ('cmi2o6b710002w59k0jekmogv', 'Carlos Rodríguez', '11223344', 'Esenciales de Analítica de Datos', '2024-01-10', 'CERT-2024-003', 'VERIFIED', 3, '2025-11-17 04:53:49.741', '2025-11-17 00:57:56');

-- ============================================================================
-- 9) Normalización final de categorías y contadores
-- ============================================================================

-- Insertar categorías faltantes (por seguridad) basadas en Course.category
INSERT IGNORE INTO CategorySummary (name, `count`)
SELECT c.category, 0
FROM Course c
LEFT JOIN CategorySummary cs ON cs.name = c.category
WHERE c.category IS NOT NULL AND c.category <> '' AND cs.id IS NULL
GROUP BY c.category;

-- Poblar categoryId cuando falte, emparejando por nombre
UPDATE Course c
JOIN CategorySummary cs ON cs.name = c.category
SET c.categoryId = cs.id
WHERE c.categoryId IS NULL;

-- Recalcular los contadores de CategorySummary de forma segura
SET @OLD_SQL_SAFE_UPDATES = @@SQL_SAFE_UPDATES;
SET SQL_SAFE_UPDATES = 0;

UPDATE CategorySummary cs
LEFT JOIN (
  SELECT categoryId, COUNT(*) AS cnt
  FROM Course
  WHERE categoryId IS NOT NULL
  GROUP BY categoryId
) agg ON agg.categoryId = cs.id
SET cs.`count` = COALESCE(agg.cnt, 0);

SET SQL_SAFE_UPDATES = @OLD_SQL_SAFE_UPDATES;

-- ============================================================================
-- 10) Verificaciones rápidas (opcional)
-- ============================================================================
SELECT 'OK' AS estado_script;
SELECT COUNT(*) AS total_usuarios FROM users;
SELECT COUNT(*) AS total_cursos FROM Course;
SELECT COUNT(*) AS total_secciones FROM CourseSection;
SELECT COUNT(*) AS total_inscripciones FROM CourseEnrollment;
SELECT COUNT(*) AS total_categorias FROM CategorySummary;
SELECT COUNT(*) AS total_certificados FROM Certificate;
