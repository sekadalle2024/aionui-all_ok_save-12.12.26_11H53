/**
 * Exemple de raccordement et d'intégration du composant ScreenSelector
 * dans la Topbar / En-tête de chat et au démarrage de l'application
 */

import React from 'react';
import ScreenSelector from './ScreenSelector';
import { initializeScreenMode } from './screenManager';

// 1. Initialisation au démarrage de l'application (ex: main.tsx ou App.tsx)
export function bootScreenMode() {
  // Restaure le mode sauvegardé dans localStorage ('wide' | 'middle' | 'normal')
  initializeScreenMode();
}

// 2. Exemple d'utilisation dans la barre supérieure de navigation (Topbar.tsx)
export const TopbarScreenSelectorExample: React.FC = () => {
  return (
    <div className="flex items-center gap-2">
      {/* Sélecteur de mode d'affichage écran (Wide / Middle / Normal) */}
      <ScreenSelector showLabel={false} />
    </div>
  );
};

export default TopbarScreenSelectorExample;
