-- ==========================================
-- DATABASE SCHEMA FOR IMPAWND
-- ==========================================

-- 1. USERS TABLE
CREATE TABLE users (
    user_id UUID PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    given_name TEXT,
    middle_name TEXT,
    last_name TEXT,
    sex TEXT,
    phone_number TEXT,
    role TEXT,
    email_verified BOOLEAN,
    id_verified BOOLEAN,
    house_number TEXT,
    street TEXT,
    barangay TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 2. INCIDENTS TABLE
CREATE TABLE incidents (
    incident_id UUID PRIMARY KEY,
    status TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    verified_at TIMESTAMP WITH TIME ZONE,
    resolved_at TIMESTAMP WITH TIME ZONE,
    verified_by UUID REFERENCES users(user_id) ON DELETE SET NULL
);

-- 3. REPORTS TABLE
CREATE TABLE reports (
    report_id UUID PRIMARY KEY,
    user_id UUID REFERENCES users(user_id) ON DELETE CASCADE,
    incident_id UUID REFERENCES incidents(incident_id) ON DELETE SET NULL,
    report_type TEXT,
    animal_type TEXT,
    number_of_animal INTEGER,
    status TEXT,
    reason TEXT,
    location TEXT,
    location_description TEXT,
    picture_url TEXT,
    last_seen TIMESTAMP WITH TIME ZONE,
    usual_time_seen TEXT,
    submitted_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 4. VERIFICATIONS TABLE
CREATE TABLE verifications (
    verification_id UUID PRIMARY KEY,
    user_id UUID REFERENCES users(user_id) ON DELETE CASCADE,
    id_type TEXT,
    id_picture_front_url TEXT,
    id_picture_back_url TEXT,
    verification_status TEXT,
    verification_method TEXT,
    rejection_reason TEXT,
    submitted_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    verified_at TIMESTAMP WITH TIME ZONE,
    verified_by UUID REFERENCES users(user_id) ON DELETE SET NULL
);