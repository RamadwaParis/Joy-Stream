# Alumni Birthday Hub

The Alumni Birthday Hub is a full-stack web application designed to help a community of alumni connect, celebrate birthdays, and stay in touch. It features a user registration system with admin approval, a dashboard to view upcoming birthdays, a user directory, and an admin panel for user management.

## Features

**For Alumni:**
-   **Secure Registration & Login:** Users can sign up for an account. Logins are handled securely with hashed passwords.
-   **Pending Approval System:** New accounts must be approved by an administrator before they can log in.
-   **Dashboard:** A central view showing today's and upcoming birthdays.
-   **Birthday Calendar:** A full-month calendar view highlighting days with alumni birthdays.
-   **Alumni Directory:** Browse a list of all other approved alumni in the network.
-   **Profile Page:** View your own profile information.
-   **Theme Toggle:** Switch between a light and dark mode for comfortable viewing.

**For Admins:**
-   **Admin Dashboard:** A separate interface for managing the community.
-   **User Approval:** View a list of pending registrations and approve or decline them.
-   **User Management:** View and manage all users in the system.

## How It Works: Architecture

The application follows a modern client-server architecture, separating the frontend (what the user sees) from the backend (the logic and data).

![Architecture Diagram](httpss://i.imgur.com/your-diagram-image.png)  <!-- You can create and link a simple diagram here -->

### 1. Frontend (Client-Side)

-   **Location:** `frontend/`
-   **Technology:** Vanilla HTML, CSS, and JavaScript.
-   **Role:** The frontend is a Single-Page Application (SPA) that runs entirely in the user's web browser. It is responsible for rendering the user interface and handling user interactions. It does **not** connect directly to the database. Instead, it makes HTTP requests (using `fetch`) to the backend API to get data or perform actions.

### 2. Backend (Server-Side)

-   **Location:** `backend/`
-   **Technology:** Node.js with the Express.js framework.
-   **Role:** The backend acts as the brain of the application. It listens for requests from the frontend, processes them, and communicates with the database. Its key responsibilities include:
    -   Exposing a RESTful API for the frontend to consume.
    -   Handling user authentication and password hashing (`crypto` module).
    -   Enforcing business logic (e.g., only admins can approve users).
    -   Securely connecting to and querying the PostgreSQL database.

### 3. Database

-   **Technology:** PostgreSQL
-   **Role:** The database is the persistent storage layer. It holds all the application's data, ensuring that information is saved even when the server restarts. The backend is the only part of the system that has direct access to the database.

---

## Database Schema

The PostgreSQL database contains several tables to organize the application's data. The primary table is `alumni`.

### `alumni` table

This is the core table for storing user information.

| Column        | Type      | Description                                                  |
| ------------- | --------- | ------------------------------------------------------------ |
| `id`          | `SERIAL`  | Unique identifier for each user (Primary Key).               |
| `fullname`    | `VARCHAR` | The user's full name.                                        |
| `email`       | `VARCHAR` | The user's email address (must be unique).                   |
| `username`    | `VARCHAR` | The user's chosen username (must be unique).                 |
| `password`    | `TEXT`    | The user's hashed password, stored as `salt:hash`.           |
| `dob`         | `DATE`    | The user's date of birth.                                    |
| `approved`    | `BOOLEAN` | `TRUE` if an admin has approved the account, otherwise `FALSE`. |
| `profile_pic` | `TEXT`    | A URL or Base64 string for the user's profile picture.       |
| `created_at`  | `TIMESTAMP`| The date and time the user account was created.              |

---

## Getting Started

To run this project locally, you will need Node.js and PostgreSQL installed.

### 1. Database Setup

1.  **Install PostgreSQL:** If you haven't already, install PostgreSQL for your operating system.

2.  **Start the PostgreSQL Server:** Before creating the database, you need to make sure the PostgreSQL service is running. The command varies by operating system:

    *   **On macOS (using Homebrew):**
        ```bash
        brew services start postgresql
        ```
    *   **On Linux (Ubuntu/Debian using systemd):**
        ```bash
        sudo systemctl start postgresql
        ```
    *   **On Windows:** The server typically runs automatically as a background service. You can verify this by opening the "Services" application and looking for a service named `postgresql`.

3.  **Create the Database:** Open a SQL shell (`psql`) and create a new database. The default name expected by the application is `alumni_jstream_db`.
    ```sql
    CREATE DATABASE alumni_jstream_db;
    ```
4.  **Automatic Table Creation:** The application's backend is configured to automatically create the necessary tables (`alumni`, `templates`, etc.) the first time it successfully connects to the database.

### 2. Backend Setup

1.  Navigate to the backend directory:
    ```bash
    cd backend
    ```
2.  Install the required Node.js packages:
    ```bash
    npm install
    ```
3.  Start the backend server:
    ```bash
    npm start / node server.js
    ```
4.  The server will start on `http://localhost:5000` and connect to the database.

### 3. Frontend Setup

1.  Open the `index.html` file from the `frontend/` directory in your web browser.
2.  The application is now running! You can register a new user or log in as the default admin (`admin@alumni.com` / `admin123`).

## API Endpoints

The backend provides the following API endpoints that the frontend uses to interact with the database.

| Method | Path                        | Description                               |
| ------ | --------------------------- | ----------------------------------------- |
| `POST` | `/api/register`             | Creates a new, unapproved user account.   |
| `POST` | `/api/login`                | Authenticates a user and returns their data.|
| `GET`  | `/api/alumni`               | Retrieves a list of all approved alumni.  |
| `GET`  | `/api/alumni/pending`       | Retrieves a list of unapproved alumni for the admin panel. |
| `PATCH`| `/api/alumni/:id/approve`   | Sets an alumnus's `approved` status to `TRUE`. |
| `DELETE`| `/api/alumni/:id`           | Deletes an alumnus from the database.     |

---

## Database Management Commands

You can interact with the PostgreSQL database directly from your command line using `psql`. This is useful for checking data, manual updates, and debugging.

You will be prompted for your database password (`Birthday25@&pp` by default) when running these commands.

### View All Alumni
```bash
psql -h localhost -p 5432 -U postgres -d alumni_jstream_db -c "SELECT id, fullname, email, approved FROM alumni;"
```

### View Pending (Unapproved) Alumni
```bash
psql -h localhost -p 5432 -U postgres -d alumni_jstream_db -c "SELECT id, fullname, email, approved FROM alumni WHERE approved = FALSE;"
```

### View Approved Alumni
```bash
psql -h localhost -p 5432 -U postgres -d alumni_jstream_db -c "SELECT id, fullname, email, approved FROM alumni WHERE approved = TRUE;"
```
### View a Single User
Select * From users;

### View Alumni
SELECT * FROM alumni;

### View only pending 
SELECT * FROM alumni WHERE approved = false;

### View only approved 
SELECT * FROM alumni WHERE approved = true;

### Approve someone manually or on the database 
UPDATE alumni SET approved = true WHERE id = 3;


### Run a database 
psql -U postgres -d alumni_jstream_db
Password for user postgres: 

### Add a User


### Update a USER

### Alter user password



### Manually Approve a User
Replace `'user@example.com'` with the email of the user you want to approve.
```bash
psql -h localhost -p 5432 -U postgres -d alumni_jstream_db -c "UPDATE alumni SET approved = TRUE WHERE email = 'user@example.com';"
```

### Delete a User
Replace `'user@example.com'` with the email of the user you want to delete.
```bash
psql -h localhost -p 5432 -U postgres -d alumni_jstream_db -c "DELETE FROM alumni WHERE email = 'user@example.com';"
```

---

## Future Improvements

-   **Messaging System:** Implement a real-time chat feature using WebSockets and store messages in the database.
-   **Profile Editing:** Connect the "Save Profile" functionality to a backend endpoint to allow users to update their information.
-   **Secure Password Reset:** Implement a token-based password reset flow via email.
-   **Deployment:** Add instructions for deploying the application to a cloud service like Heroku or Vercel.