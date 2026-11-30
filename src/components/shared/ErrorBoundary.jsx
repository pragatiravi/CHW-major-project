import { Component } from 'react';
import { AlertTriangle, RefreshCw, Home } from 'lucide-react';
import { TRANSLATIONS } from '../../utils/translations';

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      errorInfo: null
    };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    this.setState({ errorInfo });
    console.error('ErrorBoundary caught an unhandled exception:', error, errorInfo);
  }

  handleReload = () => {
    window.location.reload();
  };

  handleReset = () => {
    try {
      sessionStorage.removeItem('chw_auth_session');
    } catch {
      // ignore
    }
    window.location.href = '/';
  };

  render() {
    if (this.state.hasError) {
      let lang;
      try {
        lang = localStorage.getItem('chw_app_language') || 'en';
      } catch {
        lang = 'en';
      }
      const dict = TRANSLATIONS[lang] || TRANSLATIONS.en;

      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white rounded-2xl shadow-xl border border-slate-200 p-6 text-center">
            <div className="w-14 h-14 bg-rose-100 rounded-full flex items-center justify-center mx-auto mb-4 text-rose-600">
              <AlertTriangle size={28} />
            </div>

            <h1 className="text-xl font-bold text-slate-900 mb-2">
              {dict.errorBoundaryTitle}
            </h1>

            <p className="text-sm text-slate-600 mb-6 leading-relaxed">
              {dict.errorBoundaryBody}
            </p>

            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={this.handleReload}
                className="btn btn-primary w-full py-2.5 text-sm font-semibold flex items-center justify-center gap-2"
              >
                <RefreshCw size={16} />
                {dict.reloadApp}
              </button>

              <button
                type="button"
                onClick={this.handleReset}
                className="btn btn-secondary w-full py-2.5 text-sm font-semibold flex items-center justify-center gap-2"
              >
                <Home size={16} />
                {dict.returnToPublic}
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
