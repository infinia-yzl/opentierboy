'use client'

import React, {useState, useSyncExternalStore} from 'react';
import {useTheme} from 'next-themes';
import {MoonIcon, SunIcon} from '@radix-ui/react-icons';
import {Button, buttonVariants} from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuPortal,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {modeOf, showsDark, type FontChoice, type MagicBorderChoice, type Mode} from '@/lib/appearance';
import {magicBorderReminderIsOn, turnMagicBorderReminderOff, useFontChoice, useGameColours, useMagicBorder} from '@/components/useAppearance';

const MODE_LABELS: Record<Mode, string> = {light: 'Light', dark: 'Dark', system: 'System'};

const MAGIC_BORDER_LABELS: Record<MagicBorderChoice, string> = {starry: 'Starry', screentone: 'Screentone', speed: 'Speed lines', off: 'Off'};

const subscribeToNothing = () => () => {};

/** Keeps the menu open after a choice, so people can try the options one after another. */
const stayOpen = (event: Event) => event.preventDefault();

/**
 * The site header's Appearance menu (owner decision, 2026-10-28): Mode, Game colours and Font.
 * The button's icon shows the mode the page is in: a sun in light, a moon in dark.
 */
export function AppearanceMenu({variant = 'button'}: {variant?: 'button' | 'submenu'}) {
  // The mode is known only in the browser: render the plain button on the server and while
  // hydrating, then the real menu.
  const mounted = useSyncExternalStore(subscribeToNothing, () => true, () => false);
  const {theme, setTheme, resolvedTheme} = useTheme();
  const [font, setFont] = useFontChoice();
  const [gameColours, setGameColours] = useGameColours();
  const [magicBorder, setMagicBorder] = useMagicBorder();
  const [offWarningOpen, setOffWarningOpen] = useState(false);
  const [remindAgain, setRemindAgain] = useState(true);

  const chooseMagicBorder = (choice: MagicBorderChoice) => {
    if (choice === 'off' && magicBorder !== 'off' && magicBorderReminderIsOn()) {
      setRemindAgain(true);
      setOffWarningOpen(true);
      return;
    }
    setMagicBorder(choice);
  };

  const turnMagicBorderOff = () => {
    if (!remindAgain) turnMagicBorderReminderOff();
    setMagicBorder('off');
  };

  const icon = (dark: boolean) => (
    <>
      <SunIcon className={`h-[1.2rem] w-[1.2rem] transition-all ${dark ? '-rotate-90 scale-0' : 'rotate-0 scale-100'}`}/>
      <MoonIcon className={`absolute h-[1.2rem] w-[1.2rem] transition-all ${dark ? 'rotate-0 scale-100' : 'rotate-90 scale-0'}`}/>
    </>
  );

  const items = (
    <>
    <DropdownMenuLabel>Mode</DropdownMenuLabel>
    <DropdownMenuRadioGroup value={modeOf(theme)} onValueChange={(value) => setTheme(value)}>
      {(Object.keys(MODE_LABELS) as Mode[]).map((mode) => (
        <DropdownMenuRadioItem key={mode} value={mode} onSelect={stayOpen}>
          {MODE_LABELS[mode]}
        </DropdownMenuRadioItem>
      ))}
    </DropdownMenuRadioGroup>
    <DropdownMenuSeparator/>
    <DropdownMenuCheckboxItem checked={gameColours} onCheckedChange={setGameColours} onSelect={stayOpen}>
      Game colours
    </DropdownMenuCheckboxItem>
    <DropdownMenuSeparator/>
    <DropdownMenuLabel>Font</DropdownMenuLabel>
    <DropdownMenuRadioGroup value={font} onValueChange={(value) => setFont(value as FontChoice)}>
      <DropdownMenuRadioItem value="modern" onSelect={stayOpen} style={{fontFamily: 'var(--font-geologica)'}}>
        Modern
      </DropdownMenuRadioItem>
      <DropdownMenuRadioItem value="classic" onSelect={stayOpen} style={{fontFamily: 'var(--font-nunito)'}}>
        Classic
      </DropdownMenuRadioItem>
    </DropdownMenuRadioGroup>
    <DropdownMenuSeparator/>
    <DropdownMenuLabel>Magic Border</DropdownMenuLabel>
    <DropdownMenuRadioGroup value={magicBorder} onValueChange={(value) => chooseMagicBorder(value as MagicBorderChoice)}>
      {(Object.keys(MAGIC_BORDER_LABELS) as MagicBorderChoice[]).map((choice) => (
        <DropdownMenuRadioItem key={choice} value={choice} onSelect={choice === 'off' && variant === 'button' ? undefined : stayOpen}>
          {MAGIC_BORDER_LABELS[choice]}
        </DropdownMenuRadioItem>
      ))}
    </DropdownMenuRadioGroup>
    </>
  );

  if (!mounted && variant === 'button') {
    return (
      <Button variant="outline" size="icon" aria-label="Appearance">
        {icon(false)}
      </Button>
    );
  }

  return (
    <>
    {variant === 'submenu' ? (
      <DropdownMenuSub>
        <DropdownMenuSubTrigger>Appearance</DropdownMenuSubTrigger>
        <DropdownMenuPortal>
          <DropdownMenuSubContent className="w-56">{items}</DropdownMenuSubContent>
        </DropdownMenuPortal>
      </DropdownMenuSub>
    ) : (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="icon" aria-label="Appearance">
          {icon(showsDark(theme, resolvedTheme))}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        {items}
      </DropdownMenuContent>
    </DropdownMenu>
    )}
    <AlertDialog open={offWarningOpen} onOpenChange={setOffWarningOpen}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Turn Magic Border off?</AlertDialogTitle>
          <AlertDialogDescription>Some features will stop working.</AlertDialogDescription>
        </AlertDialogHeader>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="size-4 accent-primary" checked={!remindAgain} onChange={(event) => setRemindAgain(!event.target.checked)}/>
          Don&apos;t remind me again
        </label>
        <AlertDialogFooter>
          <AlertDialogAction onClick={turnMagicBorderOff} className={buttonVariants({variant: 'outline'})}>Turn off</AlertDialogAction>
          <AlertDialogCancel className={buttonVariants({variant: 'default'})}>Keep</AlertDialogCancel>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
    </>
  );
}
