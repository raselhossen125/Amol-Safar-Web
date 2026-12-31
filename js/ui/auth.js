// Signing in, and the two screens between sign-in and the app.
import { tr, L10n } from '../core.js';
import { esc, icon, btn, $ } from './dom.js';

const language = () => btn('language', L10n.bangla ? 'English' : 'বাংলা', { cls: 'chip lang' });
const frame = (body) => `<div class="auth"><div class="stars" aria-hidden="true"></div>${language()}
  <div class="brand"><img src="icons/icon-180.png" alt="" width="84" height="84"><h1>${esc(tr('Amar Safar'))}</h1><p>${esc(tr('Your Zikr, safe wherever you go'))}</p></div>
  <div class="card authcard">${body}</div></div>`;

export const startingPage = () => frame('<div class="spinner"></div>');
export const preparingPage = () => frame(`<div class="spinner"></div><p>${esc(tr('Bringing your data…'))}</p>`);
export const otherAccountPage = (ctx) => frame(`<h2>${esc(tr('This browser has another account\'s data'))}</h2>
  <p>${esc(tr('The data here belongs to {email}. To continue, it must be removed from this browser. Anything not yet uploaded from that account will be lost.', { email: ctx.account.engine.ownerEmail }))}</p>
  ${btn('goBack', esc(tr('Go back')), { cls: 'btn primary wide' })}${btn('replace', esc(tr('Remove it and continue')), { cls: 'btn ghost danger wide' })}`);

export function loginPage(ctx) {
  const { ui } = ctx;
  const register = ui.register;
  return frame(`<div class="seg">${btn('authMode', esc(tr('Sign in')), { v: 'in', cls: register ? '' : 'on' })}${btn('authMode', esc(tr('Create account')), { v: 'up', cls: register ? 'on' : '' })}</div>
    <form data-f="auth" novalidate>
      ${register ? `<label>${esc(tr('Your name'))}<input id="name" name="name" data-i="authName" autocomplete="name" maxlength="60" value="${esc(ui.authName)}"></label>` : ''}
      <label>${esc(tr('Email'))}<input id="email" name="email" data-i="authEmail" type="email" autocomplete="email" value="${esc(ui.authEmail)}"></label>
      <label>${esc(tr('Password'))}<input id="password" name="password" type="password" autocomplete="${register ? 'new-password' : 'current-password'}"></label>
      <label class="check"><input type="checkbox" data-c="showPassword"> ${esc(tr('Show password'))}</label>
      <p class="error" role="alert">${esc(ui.authError ? tr(ui.authError) : '')}</p>
      <button type="submit" class="btn primary wide"${ui.busy ? ' disabled' : ''}>${esc(tr(register ? 'Create account' : 'Sign in'))}</button></form>
    ${register ? '' : btn('forgot', esc(tr('Forgot password?')), { cls: 'link' })}
    <div class="or"><span>${esc(tr('or'))}</span></div>
    ${btn('google', `<span class="g">G</span> ${esc(tr('Continue with Google'))}`, { cls: 'btn ghost wide', disabled: ui.busy })}
    <small>${esc(tr('Use the same account as in the phone app to see the same data.'))}</small>`);
}
