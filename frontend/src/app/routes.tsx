import { createBrowserRouter } from 'react-router-dom';
import App from '../App';
import LoginPage from '../modules/auth/LoginPage';
import DashboardPage from '../modules/dashboard/DashboardPage';

const router = createBrowserRouter([
    {
        path: '/',
        element: <App />,
        children: [
            {
                path: 'login',
                element: <LoginPage />,
            },
            {
                path: 'dashboard',
                element: <DashboardPage />,
            }
        ],
    },
]);

export default router;
