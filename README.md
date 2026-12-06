# TaskFlow – Project Management & Collaboration Tool

TaskFlow is a full-stack project management and team collaboration application designed to help teams organize projects, manage tasks, track progress, and communicate efficiently in one place.

The application provides workspace management, project boards, task assignments, comments, notifications, and real-time collaboration.

## Features

### Authentication & User Management
- User registration and login
- Secure password hashing using bcrypt
- JWT-based authentication
- Protected routes and role-based access control
- User profile management

### Workspace Management
- Create and manage workspaces
- Invite team members
- Manage workspace members and roles
- Support for Admin, Manager, and Member roles

### Project Management
- Create, update, and delete projects
- Organize projects within workspaces
- Manage project members
- Track project progress and status

### Task Management
- Create, edit, and delete tasks
- Assign tasks to team members
- Set task priorities and deadlines
- Manage task statuses using Kanban boards
- Add subtasks and checklists
- Upload task attachments

### Comments & Collaboration
- Add, edit, and delete task comments
- Track project activities
- Collaborate with workspace members

### Notifications
- Receive notifications for task assignments
- Get notified about comments and project updates
- View notification history
- Track unread notifications
- Mark notifications as read
- Real-time updates using Socket.IO

### Additional Features
- Dashboard with project statistics
- Calendar and deadline tracking
- Activity feed
- Time tracking
- User profile settings
- Dark and light themes

## Tech Stack

**Frontend**
- React 19
- Vite
- JavaScript
- React Router
- Axios
- Recharts
- Socket.IO Client
- dnd-kit

**Backend**
- Node.js
- Express.js
- REST APIs
- Socket.IO
- JWT
- bcryptjs
- Multer

**Database**
- MongoDB
- Mongoose

**Development Tools**
- Git
- GitHub
- VS Code
- npm

## Project Structure

```text
TaskFlow/
│
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── components/
│   │   ├── context/
│   │   ├── pages/
│   │   ├── services/
│   │   └── utils/
│   ├── package.json
│   └── vite.config.js
│
├── backend/
│   ├── config/
│   ├── controllers/
│   ├── middleware/
│   ├── models/
│   ├── routes/
│   ├── sockets/
│   ├── tests/
│   ├── utils/
│   ├── app.js
│   ├── server.js
│   └── package.json
│
├── .gitignore
└── README.md
```

## Installation & Setup

### Prerequisites

- Node.js
- npm
- MongoDB (local installation or MongoDB Atlas account)
- Git

### 1. Clone the Repository

```bash
git clone https://github.com/YOUR_USERNAME/CodeAlpha_ProjectManagementTool2.git
cd CodeAlpha_ProjectManagementTool2
```

### 2. Backend Setup

```bash
cd backend
npm install
```

Create a `.env` file inside the backend directory:

```env
PORT=5001
MONGODB_URI=your_mongodb_connection_string
JWT_SECRET=your_secret_key
JWT_EXPIRES_IN=7d
CLIENT_URL=http://localhost:5173
NODE_ENV=development
SEED_DEMO_DATA=false
USE_IN_MEMORY_DB=false
UPLOAD_DIRECTORY=./uploads
```

Start the backend:

```bash
npm run dev
```

Backend runs at:

`http://localhost:5001`

Health check:

`http://localhost:5001/api/health`

### 3. Frontend Setup

Open another terminal:

```bash
cd frontend
npm install
```

Create a `.env` file inside the frontend directory:

```env
VITE_API_URL=http://localhost:5001/api
VITE_SOCKET_URL=http://localhost:5001
```

Start the frontend:

```bash
npm run dev
```

Frontend runs at:

`http://localhost:5173`

## Backend API Modules

The backend provides REST API routes for:

| Module | Base Route |
|---|---|
| Authentication | `/api/auth` |
| Users | `/api/users` |
| Workspaces | `/api/workspaces` |
| Projects | `/api/projects` |
| Tasks | `/api/tasks` |
| Comments | `/api/comments` |
| Notifications | `/api/notifications` |
| Activities | `/api/activities` |
| Time Tracking | `/api/time-entries` |

## Testing

The backend includes an API test suite.

Run:

```bash
cd backend
npm test
```

## Security

- Password hashing using bcryptjs
- JWT-based authentication
- Protected API endpoints
- Role-based access control
- Environment variables for sensitive configuration
- API rate limiting
- File upload validation

## Future Enhancements

- Email notifications
- Advanced analytics and reporting
- More collaboration features
- Deployment with cloud infrastructure

## Credits & Attribution

This repository contains an existing TaskFlow project implementation. Original development credit belongs to its original author(s).

Repository preparation, documentation, and any subsequent modifications should be attributed accurately.

## License

No license has been specified. Please obtain the original author's permission before redistributing or reusing this project.
