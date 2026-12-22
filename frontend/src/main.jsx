import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import App from './App.jsx';
import { AuthProvider } from './context/AuthContext.jsx';
import { ThemeProvider } from './context/ThemeContext.jsx';
import { AppSettingsProvider } from './context/AppSettingsContext.jsx';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ThemeProvider>
      <BrowserRouter>
        <AuthProvider>
          <AppSettingsProvider>
            <App />
            <Toaster
              position="top-right"
              toastOptions={{
                style: { borderRadius: '10px', background: 'var(--app-surface)', color: 'var(--app-text)', border: '1px solid var(--app-border)' },
              }}
            />
          </AppSettingsProvider>
        </AuthProvider>
      </BrowserRouter>
    </ThemeProvider>
  </React.StrictMode>
);
