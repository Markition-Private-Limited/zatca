import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import StagingLabel from './components/StagingLabel.jsx';
import './index.css';
import './lang/dashboard.css';
import './lang/settings.css';
import './lang/signin.css';
import './lang/records.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
    <StagingLabel />
  </React.StrictMode>
);
