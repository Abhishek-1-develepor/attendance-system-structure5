
CREATE DATABASE IF NOT EXISTS attendance_system4;
USE attendance_system4;

-- =========================================================
-- 1. DEPARTMENTS
-- =========================================================
CREATE TABLE IF NOT EXISTS departments (
    id INT PRIMARY KEY AUTO_INCREMENT,
    department_name VARCHAR(100) NOT NULL UNIQUE,
    description TEXT DEFAULT NULL,
    department_head_id INT DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_departments_name (department_name)
);

-- =========================================================
-- 2. SHIFTS
-- =========================================================
CREATE TABLE IF NOT EXISTS shifts (
    id INT PRIMARY KEY AUTO_INCREMENT,
    shift_name VARCHAR(100) NOT NULL,
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    description TEXT DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_shifts_name (shift_name)
);

-- =========================================================
-- 3. USERS
-- =========================================================
CREATE TABLE IF NOT EXISTS users (
    id INT PRIMARY KEY AUTO_INCREMENT,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(100) NOT NULL UNIQUE,
    password VARCHAR(255) NOT NULL,
    role ENUM('admin','employee') NOT NULL DEFAULT 'employee',
    status ENUM('active','inactive') NOT NULL DEFAULT 'active',
    department_id INT DEFAULT NULL,
    shift_id INT DEFAULT NULL,
    employee_id VARCHAR(50) DEFAULT NULL,
    designation VARCHAR(100) DEFAULT NULL,
    joining_date DATE DEFAULT NULL,
    emergency_contact VARCHAR(100) DEFAULT NULL,
    manager_id INT DEFAULT NULL,
    profile_photo VARCHAR(255) DEFAULT NULL,
    face_descriptor JSON DEFAULT NULL,
    face_registered BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT fk_users_department
        FOREIGN KEY (department_id)
        REFERENCES departments(id)
        ON DELETE SET NULL,

    CONSTRAINT fk_users_shift
        FOREIGN KEY (shift_id)
        REFERENCES shifts(id)
        ON DELETE SET NULL,

    CONSTRAINT fk_users_manager
        FOREIGN KEY (manager_id)
        REFERENCES users(id)
        ON DELETE SET NULL,

    INDEX idx_users_role (role),
    INDEX idx_users_department (department_id),
    INDEX idx_users_email (email),
    INDEX idx_users_employee_id (employee_id)
);

-- =========================================================
-- 4. DEPARTMENT HEAD FOREIGN KEY
-- =========================================================
-- Add this foreign key only if it does not already exist.
SET @fk_departments_head_exists = (
    SELECT COUNT(*)
    FROM information_schema.TABLE_CONSTRAINTS
    WHERE CONSTRAINT_SCHEMA = DATABASE()
      AND TABLE_NAME = 'departments'
      AND CONSTRAINT_NAME = 'fk_departments_head'
      AND CONSTRAINT_TYPE = 'FOREIGN KEY'
);

SET @sql_add_departments_head_fk = IF(
    @fk_departments_head_exists = 0,
    'ALTER TABLE departments
        ADD CONSTRAINT fk_departments_head
        FOREIGN KEY (department_head_id)
        REFERENCES users(id)
        ON DELETE SET NULL',
    'SELECT 1'
);

PREPARE stmt_add_departments_head_fk FROM @sql_add_departments_head_fk;
EXECUTE stmt_add_departments_head_fk;
DEALLOCATE PREPARE stmt_add_departments_head_fk;

-- =========================================================
-- 5. ATTENDANCE RULES
-- =========================================================
CREATE TABLE IF NOT EXISTS attendance_rules (
    id INT PRIMARY KEY AUTO_INCREMENT,
    office_start_time TIME NOT NULL DEFAULT '09:00:00',
    office_end_time TIME NOT NULL DEFAULT '18:00:00',
    late_threshold_minutes INT NOT NULL DEFAULT 15,
    half_day_threshold_minutes INT NOT NULL DEFAULT 240,
    geofence_radius_meters INT NOT NULL,
    gps_accuracy_threshold_meters INT NOT NULL DEFAULT 100,
    outside_warning_minutes INT NOT NULL DEFAULT 10,
    outside_alert_minutes INT NOT NULL DEFAULT 30,
    outside_escalation_minutes INT NOT NULL DEFAULT 60,
    outside_approval_reasons TEXT DEFAULT NULL,
    auto_checkout_enabled TINYINT(1) NOT NULL DEFAULT 1,
    auto_checkout_grace_minutes INT NOT NULL DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP
);


-- =========================================================
-- 6. ATTENDANCE
-- =========================================================
CREATE TABLE IF NOT EXISTS attendance (
    id INT PRIMARY KEY AUTO_INCREMENT,
    user_id INT NOT NULL,
    attendance_date DATE NOT NULL,
    check_in DATETIME DEFAULT NULL,
    check_out DATETIME DEFAULT NULL,
    working_hours DECIMAL(5,2) DEFAULT 0.00,
    latitude DECIMAL(10,8) DEFAULT NULL,
    longitude DECIMAL(11,8) DEFAULT NULL,

    status ENUM(
        'Present',
        'Late',
        'Half Day',
        'Absent',
        'Holiday'
    ) NOT NULL DEFAULT 'Present',

    checkout_source ENUM('MANUAL','AUTO') DEFAULT NULL,

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT fk_attendance_user
        FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE CASCADE,

    UNIQUE KEY uq_daily_attendance (user_id, attendance_date),
    INDEX idx_attendance_date (attendance_date),
    INDEX idx_attendance_status (status),
    INDEX idx_attendance_user_date (user_id, attendance_date)
);

-- =========================================================
-- 7. ATTENDANCE CORRECTION REQUESTS
-- =========================================================
CREATE TABLE IF NOT EXISTS attendance_correction_requests (
    id INT PRIMARY KEY AUTO_INCREMENT,
    attendance_id INT NOT NULL,
    user_id INT NOT NULL,

    field_name ENUM(
        'check_in',
        'check_out',
        'attendance_date',
        'status'
    ) NOT NULL,

    original_value VARCHAR(100) DEFAULT NULL,
    requested_value VARCHAR(100) NOT NULL,
    reason TEXT NOT NULL,
    rejection_reason TEXT DEFAULT NULL,

    status ENUM(
        'Pending',
        'Approved',
        'Rejected'
    ) NOT NULL DEFAULT 'Pending',

    reviewed_by INT DEFAULT NULL,
    reviewed_at DATETIME DEFAULT NULL,

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT fk_correction_attendance
        FOREIGN KEY (attendance_id)
        REFERENCES attendance(id)
        ON DELETE CASCADE,

    CONSTRAINT fk_correction_user
        FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE CASCADE,

    CONSTRAINT fk_correction_reviewer
        FOREIGN KEY (reviewed_by)
        REFERENCES users(id)
        ON DELETE SET NULL,

    INDEX idx_correction_attendance (attendance_id),
    INDEX idx_correction_user (user_id),
    INDEX idx_correction_status (status),
    INDEX idx_correction_created (created_at)
);

-- =========================================================
-- 8. LEAVES
-- =========================================================
CREATE TABLE IF NOT EXISTS leaves (
    id INT PRIMARY KEY AUTO_INCREMENT,
    user_id INT NOT NULL,
    leave_type VARCHAR(50) NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    days_count INT NOT NULL DEFAULT 1,
    reason TEXT NOT NULL,

    status ENUM(
        'Pending',
        'Approved',
        'Rejected'
    ) NOT NULL DEFAULT 'Pending',

    approved_by INT DEFAULT NULL,
    approved_at DATETIME DEFAULT NULL,

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT fk_leaves_user
        FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE CASCADE,

    CONSTRAINT fk_leaves_approver
        FOREIGN KEY (approved_by)
        REFERENCES users(id)
        ON DELETE SET NULL,

    INDEX idx_leaves_status (status),
    INDEX idx_leaves_user (user_id),
    INDEX idx_leaves_date_range (start_date, end_date)
);

-- =========================================================
-- 9. HOLIDAYS
-- =========================================================
CREATE TABLE IF NOT EXISTS holidays (
    id INT PRIMARY KEY AUTO_INCREMENT,
    title VARCHAR(150) NOT NULL,
    holiday_date DATE NOT NULL,
    holiday_type VARCHAR(50) NOT NULL DEFAULT 'Company',
    is_national TINYINT(1) NOT NULL DEFAULT 0,
    is_company TINYINT(1) NOT NULL DEFAULT 1,
    description TEXT DEFAULT NULL,
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    UNIQUE KEY uq_holiday_date (holiday_date, title),
    INDEX idx_holidays_date (holiday_date)
);

-- =========================================================
-- 10. EMPLOYEE TRACKING
-- =========================================================
CREATE TABLE IF NOT EXISTS employee_tracking (
    id INT PRIMARY KEY AUTO_INCREMENT,
    user_id INT NOT NULL,
    attendance_id INT DEFAULT NULL,
    latitude DECIMAL(10,8) DEFAULT NULL,
    longitude DECIMAL(11,8) DEFAULT NULL,
    accuracy DECIMAL(10,2) DEFAULT NULL,
    tracked_at DATETIME DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_tracking_user
        FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE CASCADE,

    CONSTRAINT fk_tracking_attendance
        FOREIGN KEY (attendance_id)
        REFERENCES attendance(id)
        ON DELETE SET NULL,

    INDEX idx_tracking_user (user_id),
    INDEX idx_tracking_time (tracked_at),
    INDEX idx_tracking_attendance (attendance_id)
);

-- =========================================================
-- 11. OUTSIDE OFFICE ACTIVITIES
-- =========================================================
CREATE TABLE IF NOT EXISTS outside_office_activities (
    id INT PRIMARY KEY AUTO_INCREMENT,
    user_id INT NOT NULL,
    attendance_id INT NOT NULL,
    reason VARCHAR(80) DEFAULT NULL,
    description VARCHAR(255) DEFAULT NULL,

    status ENUM(
        'Pending',
        'Approved',
        'Rejected',
        'Completed'
    ) NOT NULL DEFAULT 'Pending',

    approval_status ENUM(
        'Pending',
        'Approved',
        'Rejected'
    ) NOT NULL DEFAULT 'Pending',

    requires_approval TINYINT(1) NOT NULL DEFAULT 0,

    started_at DATETIME NOT NULL,
    returned_at DATETIME DEFAULT NULL,
    duration_minutes INT DEFAULT NULL,

    start_latitude DECIMAL(10,8) DEFAULT NULL,
    start_longitude DECIMAL(11,8) DEFAULT NULL,
    return_latitude DECIMAL(10,8) DEFAULT NULL,
    return_longitude DECIMAL(11,8) DEFAULT NULL,

    approved_by INT DEFAULT NULL,
    approved_at DATETIME DEFAULT NULL,
    alert_level TINYINT NOT NULL DEFAULT 0,

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT fk_outside_user
        FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE CASCADE,

    CONSTRAINT fk_outside_attendance
        FOREIGN KEY (attendance_id)
        REFERENCES attendance(id)
        ON DELETE CASCADE,

    CONSTRAINT fk_outside_approver
        FOREIGN KEY (approved_by)
        REFERENCES users(id)
        ON DELETE SET NULL,

    INDEX idx_outside_user (user_id),
    INDEX idx_outside_attendance (attendance_id),
    INDEX idx_outside_status (status),
    INDEX idx_outside_started (started_at)
);

-- =========================================================
-- 12. NOTIFICATIONS
-- =========================================================
CREATE TABLE IF NOT EXISTS notifications (
    id INT PRIMARY KEY AUTO_INCREMENT,
    user_id INT NOT NULL,
    title VARCHAR(150) NOT NULL,
    message TEXT NOT NULL,
    notification_type VARCHAR(50) NOT NULL,
    is_read TINYINT(1) NOT NULL DEFAULT 0,
    related_id INT DEFAULT NULL,
    role VARCHAR(50) DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_notifications_user
        FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE CASCADE,

    INDEX idx_notifications_user (user_id),
    INDEX idx_notifications_read (is_read)
);

-- =========================================================
-- 13. AUDIT LOGS
-- =========================================================
CREATE TABLE IF NOT EXISTS audit_logs (
    id INT PRIMARY KEY AUTO_INCREMENT,
    user_id INT DEFAULT NULL,
    action VARCHAR(100) NOT NULL,
    entity_type VARCHAR(100) NOT NULL,
    entity_id INT DEFAULT NULL,
    details JSON DEFAULT NULL,
    ip_address VARCHAR(45) DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_audit_user
        FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE SET NULL,

    INDEX idx_audit_user (user_id),
    INDEX idx_audit_entity (entity_type, entity_id)
);

-- =========================================================
-- 14. REPORT EXPORTS
-- =========================================================
CREATE TABLE IF NOT EXISTS report_exports (
    id INT PRIMARY KEY AUTO_INCREMENT,
    generated_by INT DEFAULT NULL,
    report_type VARCHAR(50) NOT NULL,
    filters_json JSON DEFAULT NULL,
    file_name VARCHAR(255) DEFAULT NULL,
    file_path VARCHAR(500) DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_reports_user
        FOREIGN KEY (generated_by)
        REFERENCES users(id)
        ON DELETE SET NULL,

    INDEX idx_report_exports_type (report_type),
    INDEX idx_report_exports_created (created_at)
);

-- =========================================================
-- 15. REFRESH TOKENS
-- =========================================================
CREATE TABLE IF NOT EXISTS refresh_tokens (
    id INT PRIMARY KEY AUTO_INCREMENT,
    user_id INT NOT NULL,
    token_hash VARCHAR(255) NOT NULL,
    expires_at DATETIME NOT NULL,
    revoked BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_refresh_tokens_user
        FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE CASCADE,

    INDEX idx_refresh_tokens_user (user_id),
    INDEX idx_refresh_tokens_expires (expires_at)
);

-- =========================================================
-- VERIFY DATABASE
-- =========================================================
SELECT DATABASE() AS current_database;

SHOW TABLES;