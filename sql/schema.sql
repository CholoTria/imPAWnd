create table users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  given_name text not null,
  middle_name text,
  last_name text not null,
  email text unique not null,
  email_verified boolean not null default false,
  phone_number text,
  house_number text,
  street text,
  barangay text check (barangay in (
    'Apollo', 'Bagong Paraiso', 'Balut', 'Bayan', 'Calero', 'Centro I', 'Centro II', 'Dona', 'Kabalutan', 'Kaparangan',
    'Maria Fe', 'Masantol', 'Mulawin', 'Pag-asa', 'Paking-Carbonero', 'Palihan', 'Pantalan Bago', 'Pantalan Luma', 'Parang Parang', 'Puksuan',
    'Sibul', 'Silahis', 'Tagumpay', 'Tala', 'Talimundoc', 'Tapulao', 'Tenejero', 'Tugatog', 'Wawa'
  )),
<<<<<<< Updated upstream
  role text not null default 'User' check (role in (
    'Resdent', 'Caretaker', 'Dog Catcher', 'Admin'
=======
  role text not null default 'Resident' check (role in (
    'Resident', 'Caretaker', 'Dog Catcher', 'Admin'
>>>>>>> Stashed changes
  )),
  created_at timestamptz not null default now()
);


-- Verifications table

create table verifications (
  verification_id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(user_id) on delete cascade,
  id_type text check (id_type in (
    'National ID', 'Driver''s License', 'Postal ID',
    'Senior Citizen ID', 'Voter''s ID', 'Barangay ID',
    'School ID', 'Philhealth ID'
  )),
  id_picture_front_url text,
  id_picture_back_url text,
  submitted_at timestamptz not null default now(),
  verification_status text not null default 'pending'
    check (verification_status in ('pending', 'rejected', 'verified')),
  verification_method text not null
    check (verification_method in ('self-upload', 'in-person')),
  rejection_reason text,
  verified_at timestamptz,
  verified_by uuid references users(user_id)
);