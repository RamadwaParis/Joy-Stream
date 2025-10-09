-- //schema.sql

This script sets up the required tables for the Alumni Birthday Hub.
-- Run this script against your 'alumni_db' database.
-- Example command: psql -d alumni_db -f database.sql

-- Drop tables if they exist to ensure a clean slate
DROP TABLE IF EXISTS direct_messages;
DROP TABLE IF EXISTS message_templates;
DROP TABLE IF EXISTS users;

-- Create the users table to store alumni information
CREATE TABLE users (
id SERIAL PRIMARY KEY,
fullname VARCHAR(255) NOT NULL,
email VARCHAR(255) UNIQUE NOT NULL,
username VARCHAR(100) UNIQUE NOT NULL,
password_hash VARCHAR(255) NOT NULL,
dob DATE NOT NULL,
grad_year INT,
phone_number VARCHAR(50),
profile_pic_url VARCHAR(255),
is_approved BOOLEAN DEFAULT FALSE,
is_admin BOOLEAN DEFAULT FALSE,
created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Create the message_templates table for the admin
CREATE TABLE message_templates (
id SERIAL PRIMARY KEY,
name VARCHAR(100) NOT NULL,
content TEXT NOT NULL,
created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Create the direct_messages table for user-to-user communication
CREATE TABLE direct_messages (
id SERIAL PRIMARY KEY,
sender_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
receiver_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
content TEXT NOT NULL,
is_read BOOLEAN DEFAULT FALSE,
created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS alumni (
    id SERIAL PRIMARY KEY,
    fullname VARCHAR(100),
    email VARCHAR(100) UNIQUE,
    username VARCHAR(50) UNIQUE,
    password VARCHAR(255),
    dob DATE,
    approved BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);



-- Insert a default admin user for initial login
-- Password is 'admin123'
INSERT INTO users (fullname, email, username, password_hash, dob, is_approved, is_admin) VALUES
('Admin', 'admin@alumni.com', 'admin', '2b10$fGslpA8dxtQM/6A/BAmEseM94aH4.eK4DqB/yL2bTz.fPz7V0V.3y', '1990-01-01', TRUE, TRUE);

-- Insert some default birthday message templates
INSERT INTO message_templates (name, content) VALUES
('Standard', 'Wishing you a wonderful birthday filled with joy and success!'),
('Friendly', 'Happy Birthday! May your day be as bright as your smile.'),
('Formal', 'Happy Birthday. Wishing you continued success and good health.'),
('Funny', 'Another year wiser – or at least better at pretending! Happy Birthday!');

-- Add indexes for better query performance on foreign keys
CREATE INDEX ON direct_messages (sender_id);
CREATE INDEX ON direct_messages (receiver_id);
CREATE INDEX ON direct_messages (sender_id, receiver_id);

-- Print a success message
\echo '✅ Database tables created and default data inserted successfully.'