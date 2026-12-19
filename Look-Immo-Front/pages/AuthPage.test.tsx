// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const handleNavigate = vi.fn();

// The server is faked; the auth store is the real one, so a successful login
// goes through the same state change + role-based redirect as in production.
vi.mock('@/services/api', () => ({
  authAPI: { login: vi.fn(), register: vi.fn(), logout: vi.fn(), getMe: vi.fn() },
  usersAPI: { update: vi.fn() },
  favoritesAPI: { add: vi.fn(), remove: vi.fn() },
}));
vi.mock('@/services/notificationStore', () => ({
  notify: { success: vi.fn(), info: vi.fn(), error: vi.fn() },
}));
vi.mock('@/hooks/useSEO', () => ({ useSEO: vi.fn() }));
vi.mock('@/context/UIContext', () => ({ useUI: () => ({ handleNavigate }) }));

import { authAPI } from '@/services/api';
import { useAuthStore } from '@/stores/useAuthStore';
import AuthPage from './AuthPage';

const login = vi.mocked(authAPI.login);
const register = vi.mocked(authAPI.register);

const user = (role: string) => ({ id: 'u1', name: 'Test', email: 'client@example.com', role, favorites: [] }) as never;

const emailField = () => screen.getByLabelText(/adresse email/i);
const passwordField = () => screen.getByLabelText(/^mot de passe$/i);
const submit = () => document.querySelector<HTMLButtonElement>('button[type="submit"]')!;

const fillLogin = async (email = 'client@example.com', password = 'S3cret!pass') => {
  const u = userEvent.setup();
  await u.type(emailField(), email);
  await u.type(passwordField(), password);
  return u;
};

beforeEach(() => {
  vi.clearAllMocks();
  useAuthStore.setState({ user: null, isSessionLoading: false, pendingToggles: [] });
});
afterEach(cleanup);

describe('login form', () => {
  it('sends exactly what the visitor typed and signs a client in to the home page', async () => {
    login.mockResolvedValue(user('client'));
    render(<AuthPage />);

    const u = await fillLogin();
    await u.click(submit());

    expect(login).toHaveBeenCalledWith({ email: 'client@example.com', password: 'S3cret!pass' });
    expect(useAuthStore.getState().user).toMatchObject({ role: 'client' });
    expect(handleNavigate).toHaveBeenCalledWith('home');
  });

  it.each(['admin', 'agent'])('sends an %s to the admin dashboard', async (role) => {
    login.mockResolvedValue(user(role));
    render(<AuthPage />);

    const u = await fillLogin();
    await u.click(submit());

    expect(handleNavigate).toHaveBeenCalledWith('admin');
  });

  it('shows the server error and stays on the form when credentials are wrong', async () => {
    login.mockRejectedValue(new Error('Email ou mot de passe incorrect.'));
    render(<AuthPage />);

    const u = await fillLogin();
    await u.click(submit());

    expect(await screen.findByText('Email ou mot de passe incorrect.')).toBeTruthy();
    expect(useAuthStore.getState().user).toBeNull();
    expect(handleNavigate).not.toHaveBeenCalled();
    expect(submit().disabled).toBe(false); // can try again
  });

  it('falls back to a generic message when the error has none', async () => {
    login.mockRejectedValue(new Error(''));
    render(<AuthPage />);

    const u = await fillLogin();
    await u.click(submit());

    expect(await screen.findByText("Erreur d'authentification.")).toBeTruthy();
  });

  it('disables the button while signing in, so a double click sends one request', async () => {
    let finish!: (v: unknown) => void;
    login.mockReturnValue(new Promise((r) => { finish = r; }) as never);
    render(<AuthPage />);

    const u = await fillLogin();
    await u.click(submit());
    expect(submit().disabled).toBe(true);
    await u.click(submit());

    expect(login).toHaveBeenCalledTimes(1);
    await act(async () => finish(user('client')));
  });

  it('keeps an accessible name on the button while signing in (spinner only on screen)', async () => {
    let finish!: (v: unknown) => void;
    login.mockReturnValue(new Promise((r) => { finish = r; }) as never);
    render(<AuthPage />);

    const u = await fillLogin();
    await u.click(submit());

    expect(screen.getByRole('button', { name: 'Connexion en cours…' })).toBe(submit());
    await act(async () => finish(user('client')));
  });

  it('does not call the server when required fields are empty', async () => {
    render(<AuthPage />);
    await userEvent.setup().click(submit());
    expect(login).not.toHaveBeenCalled();
  });

  it('clears the previous error when the visitor tries again', async () => {
    login.mockRejectedValueOnce(new Error('Email ou mot de passe incorrect.')).mockResolvedValueOnce(user('client'));
    render(<AuthPage />);

    const u = await fillLogin();
    await u.click(submit());
    expect(await screen.findByText('Email ou mot de passe incorrect.')).toBeTruthy();

    await u.click(submit());
    expect(screen.queryByText('Email ou mot de passe incorrect.')).toBeNull();
  });

  it('shows and hides the password', async () => {
    render(<AuthPage />);
    const u = userEvent.setup();
    expect(passwordField().getAttribute('type')).toBe('password');
    await u.click(screen.getByRole('button', { name: /afficher ou masquer/i }));
    expect(passwordField().getAttribute('type')).toBe('text');
    await u.click(screen.getByRole('button', { name: /afficher ou masquer/i }));
    expect(passwordField().getAttribute('type')).toBe('password');
  });

  it('links to password recovery', async () => {
    render(<AuthPage />);
    await userEvent.setup().click(screen.getByRole('button', { name: /mot de passe oublié/i }));
    expect(handleNavigate).toHaveBeenCalledWith('forgot-password');
  });
});

describe('sign-up form', () => {
  it('collects name and phone, capitalises the name, and registers', async () => {
    register.mockResolvedValue(user('client'));
    render(<AuthPage initialMode="signup" />);
    const u = userEvent.setup();

    await u.type(screen.getByLabelText(/nom complet/i), 'amira ben salah');
    await u.type(screen.getByLabelText(/téléphone/i), '+216 20 123 456');
    await u.type(emailField(), 'amira@example.com');
    await u.type(passwordField(), 'S3cret!pass');
    await u.click(submit());

    expect(register).toHaveBeenCalledWith({
      name: 'Amira Ben Salah',
      email: 'amira@example.com',
      password: 'S3cret!pass',
      phone: '+216 20 123 456',
    });
    expect(login).not.toHaveBeenCalled();
  });

  it('ignores letters typed into the phone field', async () => {
    render(<AuthPage initialMode="signup" />);
    await userEvent.setup().type(screen.getByLabelText(/téléphone/i), '20a1b2');
    expect((screen.getByLabelText(/téléphone/i) as HTMLInputElement).value).toBe('2012');
  });

  it('switches between login and sign-up, hiding the extra fields on login', async () => {
    render(<AuthPage />);
    const u = userEvent.setup();
    expect(screen.queryByLabelText(/nom complet/i)).toBeNull();

    // the footer toggle is the non-submit button labelled "S'inscrire"
    const toggle = screen.getAllByRole('button', { name: /s'inscrire/i }).find((b) => b.getAttribute('type') === 'button')!;
    await u.click(toggle);

    expect(screen.getByLabelText(/nom complet/i)).toBeTruthy();
    expect(screen.getByLabelText(/téléphone/i)).toBeTruthy();
  });
});
