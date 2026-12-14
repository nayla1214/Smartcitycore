import {
  useContext,
  useId,
  useRef,
  useState,
} from 'react';

import { useNavigate } from 'react-router-dom';

import {
  GoogleOAuthProvider,
  GoogleLogin,
} from '@react-oauth/google';

import { AuthContext } from '../context/AuthContext';
import { api } from '../services/api';

import styles from './GoogleAuthButton.module.css';

const GoogleAuthContent = ({ disabled = false }) => {
  const { login } = useContext(AuthContext);
  const navigate = useNavigate();

  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [credential, setCredential] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const busyRef = useRef(false);
  const passwordId = useId();

  const completeLogin = (data) => {
    if (!data.token) {
      throw new Error(
        'El servidor no devolvió una sesión válida.'
      );
    }

    login(data);

    try {
      sessionStorage.removeItem(
        'smartcity_pending_registration'
      );
    } catch {
      // La sesión no depende de este almacenamiento.
    }

    const destination =
      data.role === 'ADMIN' || data.role === 'SUPERADMIN'
        ? '/admin'
        : data.role === 'DOCENTE'
          ? '/docente'
          : '/dashboard';

    navigate(destination, { replace: true });
  };

  const authenticate = async (
    googleCredential,
    accountPassword
  ) => {
    if (busyRef.current || disabled) return;

    busyRef.current = true;
    setBusy(true);
    setError('');

    try {
      const body = {
        credential: googleCredential,
      };

      if (accountPassword !== undefined) {
        body.password = accountPassword;
      }

      const data = await api.post('/auth/google', body);

      if (data.requiresPassword === true) {
        setCredential(googleCredential);
        setEmail(data.email || '');
        setPassword('');
        return;
      }

      completeLogin(data);
    } catch (err) {
      setError(
        err.message || 'No se pudo acceder con Google.'
      );

      setPassword('');
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const handleGoogleSuccess = (response) => {
    if (!response.credential) {
      setError(
        'Google no devolvió una credencial válida.'
      );
      return;
    }

    authenticate(response.credential);
  };

  const handleLinkAccount = (event) => {
    event.preventDefault();

    if (!password || !credential) return;

    authenticate(credential, password);
  };

  const cancelLink = () => {
    if (busyRef.current) return;

    setCredential('');
    setEmail('');
    setPassword('');
    setError('');
  };

  return (
    <div className={styles.container}>
     

      {error && (
        <div className={styles.error} role="alert">
          {error}
        </div>
      )}

      {credential ? (
        <form
          className={styles.linkForm}
          onSubmit={handleLinkAccount}
          aria-busy={busy}
        >
          <h3>Vincula tu cuenta</h3>

          <p>
            Ya tienes una cuenta con <strong>{email}</strong>.
            Confirma tu contraseña de SMARTCITYCORE.
          </p>

          <label htmlFor={passwordId}>
            Contraseña actual
          </label>

          <input
            id={passwordId}
            name="google-link-password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) =>
              setPassword(event.target.value)
            }
            placeholder="Tu contraseña de SMARTCITYCORE"
            disabled={busy || disabled}
            required
          />

          <button
            type="submit"
            className={styles.confirmButton}
            disabled={busy || disabled || !password}
          >
            {busy ? 'Vinculando...' : 'Vincular y entrar'}
          </button>

          <button
            type="button"
            className={styles.cancelButton}
            onClick={cancelLink}
            disabled={busy || disabled}
          >
            Cancelar
          </button>
        </form>
      ) : (
        <>
          {!busy && !disabled && (
            <div className={styles.googleButton}>
              <GoogleLogin
                onSuccess={handleGoogleSuccess}
                onError={() => {
                  setError(
                    'No se pudo abrir el acceso con Google. Inténtalo nuevamente.'
                  );
                }}
                theme="outline"
                size="large"
                shape="pill"
                text="continue_with"
                locale="es"
                useOneTap={false}
                auto_select={false}
              />
            </div>
          )}

          {busy && (
            <p className={styles.status} role="status">
              Verificando tu cuenta...
            </p>
          )}
        </>
      )}
    </div>
  );
};

const GoogleAuthButton = ({ disabled = false }) => {
  const [scriptError, setScriptError] = useState(false);

  const clientId = (
    import.meta.env.VITE_GOOGLE_CLIENT_ID || ''
  ).trim();

  if (!clientId) {
    return (
      <p className={styles.error} role="alert">
        Falta configurar VITE_GOOGLE_CLIENT_ID en el frontend.
      </p>
    );
  }

  if (scriptError) {
    return (
      <p className={styles.error} role="alert">
        No se pudo cargar Google. Revisa tu conexión
        y recarga la página.
      </p>
    );
  }

  return (
    <GoogleOAuthProvider
      clientId={clientId}
      onScriptLoadError={() => setScriptError(true)}
    >
      <GoogleAuthContent disabled={disabled} />
    </GoogleOAuthProvider>
  );
};

export default GoogleAuthButton;