import { useEffect, useRef, type KeyboardEvent, type RefObject } from 'react';
import logoMark from '../../../assets/logo-mark.svg?raw';
import { Icon } from '../../../components/Icon';
import type { IconName } from '../../../components/icons';
import { useSession } from '../../../hooks/useSession';
import type { AppState, Ref, RouteModel } from '../../../types';
import { useView } from '../ViewContext';

const MODE_ICONS: IconName[] = ['moto', 'car', 'tuk', 'walk'];

interface TopBarProps {
  state: AppState;
  isDark: boolean;
  topRef: RefObject<HTMLDivElement | null>;
  dirTopRef: RefObject<HTMLDivElement | null>;
  searchRef: RefObject<HTMLInputElement | null>;
  profileButtonRef: RefObject<HTMLButtonElement | null>;
  accountOpen: boolean;
  onBack: () => void;
  onSearchFocus: () => void;
  onQueryChange: (query: string) => void;
  onToggleLanguage: () => void;
  onToggleTheme: () => void;
  onToggleLayerPanel: () => void;
  onToggleAccount: () => void;
  onCloseAccount: () => void;
  onLogout: () => void;
  onSelectMode: (mode: number) => void;
  onEditDestination: () => void;
}

/** Floating search pill, round profile button and menu, and the directions header. */
export function TopBar(props: TopBarProps) {
  const { state, accountOpen, profileButtonRef } = props;
  const session = useSession();
  const view = useView();
  const { copy } = view;
  const searching = state.view === 'search';
  const place = state.view === 'place' && Boolean(state.cur);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuItems = () => Array.from(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);

  useEffect(() => {
    if (accountOpen) menuItems()[0]?.focus();
  }, [accountOpen]);

  /* On phones the Layers panel would cover the menu, so opening the menu closes it. */
  const toggleAccount = () => {
    if (!accountOpen && state.showLay && window.matchMedia('(max-width: 767px)').matches) props.onToggleLayerPanel();
    props.onToggleAccount();
  };

  const onMenuKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const items = menuItems();
    const index = items.indexOf(document.activeElement as HTMLElement);
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      items[(index + step + items.length) % items.length]?.focus();
    } else if (event.key === 'Tab') {
      event.preventDefault();
      props.onCloseAccount();
      profileButtonRef.current?.focus();
    }
  };

  /* Close on an outside press. The latest callback is read through a ref so the
     listener is not re-added (and focus not stolen) on every render. */
  const closeRef = useRef(props.onCloseAccount);
  closeRef.current = props.onCloseAccount;
  useEffect(() => {
    if (!accountOpen) return undefined;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!menuRef.current?.contains(target) && !profileButtonRef.current?.contains(target)) closeRef.current();
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [accountOpen, profileButtonRef]);

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    /* First Escape only leaves the field; the window handler then stages
       close-layers and back. */
    if (event.key === 'Escape') {
      event.stopPropagation();
      event.preventDefault();
      event.currentTarget.blur();
    } else if (event.key === 'Enter') {
      document.getElementById('spanel')?.querySelector<HTMLButtonElement>('.row')?.click();
    }
  };

  const openGuide = () => {
    props.onCloseAccount();
    window.dispatchEvent(new Event('chrok:tour'));
  };

  return (
    <div className="top" id="top" ref={props.topRef}>
      <header className="topbar">
        <button
          className="tb-back"
          id="sBack"
          type="button"
          hidden={!(searching || place)}
          aria-label={copy.backLabel}
          onClick={props.onBack}
        >
          <Icon name="back" />
        </button>

        <label className="srch" id="searchBar" data-tour="search" title={copy.search}>
          <span className="srch-logo" aria-hidden="true" dangerouslySetInnerHTML={{ __html: logoMark }} />
          <input
            id="q"
            ref={props.searchRef}
            type="search"
            autoComplete="off"
            aria-label={state.searchPurpose === 'destination' ? copy.whereTo : copy.search}
            placeholder={state.searchPurpose === 'destination' ? copy.whereTo : copy.searchPlace}
            value={state.view === 'place' && state.cur ? view.nameOf(view.resolve(state.cur)) : state.view === 'search' ? state.query : ''}
            onFocus={props.onSearchFocus}
            onChange={(event) => props.onQueryChange(event.target.value)}
            onKeyDown={onKeyDown}
          />
        </label>

        <button
          className="profile-btn"
          id="profileBtn"
          ref={props.profileButtonRef}
          type="button"
          data-tour="profile"
          aria-haspopup="menu"
          aria-expanded={accountOpen}
          aria-label={copy.profile}
          title={copy.profile}
          onClick={toggleAccount}
        >
          <svg className="prof-ic" viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="9" r="3.5" />
            <path d="M5 20c1.2-3.5 4-5 7-5s5.8 1.5 7 5" />
          </svg>
          <span className="prof-dot" aria-hidden="true" />
        </button>
      </header>

      <div className="profile-menu" id="profileMenu" role="menu" ref={menuRef} onKeyDown={onMenuKeyDown} hidden={!accountOpen}>
        <div className="profile-menu-head">
          <span className="profile-avatar">{session ? 'C' : 'G'}</span>
          <span>
            <b id="profileLabel">{session ? copy.demoAccess : copy.guest}</b>
            <small id="profileStatus">{session ? copy.demoSession : copy.guestStatus}</small>
          </span>
        </div>
        <button
          className="pm-row"
          id="lang"
          type="button"
          role="menuitem"
          aria-label={copy.switchLanguage}
          onClick={props.onToggleLanguage}
        >
          <span>{copy.language}</span>
          <b>{state.lang === 'en' ? 'ខ្មែរ' : 'English'}</b>
        </button>
        <button
          className="pm-row"
          id="menuTheme"
          type="button"
          role="menuitem"
          onClick={props.onToggleTheme}
        >
          <span>{copy.mapTheme}</span>
          <b>{props.isDark ? copy.themeToLight : copy.themeToDark}</b>
        </button>
        <button type="button" className="pm-row" id="menuGuide" role="menuitem" onClick={openGuide}>
          <span>{copy.showGuide}</span>
        </button>
        {session ? (
          <button type="button" className="pm-logout" id="profileLogout" role="menuitem" onClick={props.onLogout}>
            {copy.logout}
          </button>
        ) : (
          <button
            type="button"
            className="pm-logout"
            id="profileSignIn"
            role="menuitem"
           
            onClick={() => {
              location.hash = 'login';
            }}
          >
            {copy.signIn}
          </button>
        )}
      </div>

      <div className="dir-top" id="dirTop" ref={props.dirTopRef} hidden={state.view !== 'dir'}>
        {state.view === 'dir' && state.R && state.cur && (
          <DirectionsHeader
            route={state.R}
            destination={state.cur}
            mode={state.mode}
            onBack={props.onBack}
            onSelectMode={props.onSelectMode}
            onEditDestination={props.onEditDestination}
          />
        )}
      </div>
    </div>
  );
}

interface DirectionsHeaderProps {
  route: RouteModel;
  destination: Ref;
  mode: number;
  onBack: () => void;
  onSelectMode: (mode: number) => void;
  onEditDestination: () => void;
}

function DirectionsHeader({ route, destination, mode, onBack, onSelectMode, onEditDestination }: DirectionsHeaderProps) {
  const view = useView();
  const { copy } = view;
  return (
    <>
      <div className="dir-row">
        <button className="ibtn" id="dBack" type="button" aria-label={copy.backLabel} onClick={onBack}>
          <Icon name="back" />
        </button>
        <div className="fields">
          <div className="field field-from">
            <span className="d" style={{ background: 'var(--ink)' }} />
            <span className="field-txt">{copy.yourLoc}</span>
          </div>
          <button className="field" id="dTo" type="button" onClick={onEditDestination}>
            <span className="d" style={{ background: 'var(--mute)', borderRadius: '50% 50% 50% 0', transform: 'rotate(-45deg)' }} />
            <span className="field-txt">{view.nameOf(view.resolve(destination))}</span>
          </button>
        </div>
      </div>
      <div className="modes">
        {MODE_ICONS.map((icon, index) => {
          const minutes = view.eta(route, 'dry', index);
          return (
            <button
              key={icon}
              className="mode"
              type="button"
              aria-pressed={mode === index}
              aria-label={`${copy.modes[index]}, ${minutes} ${copy.min}`}
              onClick={() => onSelectMode(index)}
            >
              <Icon name={icon} />
              {minutes} {copy.min}
            </button>
          );
        })}
      </div>
    </>
  );
}
