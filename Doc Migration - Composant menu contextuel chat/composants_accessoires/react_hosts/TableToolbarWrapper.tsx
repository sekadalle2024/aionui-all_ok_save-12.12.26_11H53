import React from 'react';
import { Table as TableIcon } from 'lucide-react';

interface TableToolbarWrapperProps {
  children: React.ReactNode;
  onTableModified?: () => void;
}

const TableToolbarWrapper: React.FC<TableToolbarWrapperProps> = ({ children, onTableModified: _onTableModified }) => {
  return (
    <div data-eaudit-table='true' className='my-3 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 shadow-sm overflow-hidden'>
      <div className='flex items-center justify-between gap-2 px-3 py-2 bg-gray-50 dark:bg-gray-800/80 border-b border-gray-200 dark:border-gray-700'>
        <div className='flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400'>
          <TableIcon className='w-3.5 h-3.5 text-[#6b1102] dark:text-[#ff6b5b]' />
          <span className='font-medium text-gray-700 dark:text-gray-200'>Tableau E-audit</span>
          <span className='hidden sm:inline'>· Clic droit pour le Menu Table</span>
        </div>
      </div>
      <div className='overflow-x-auto p-2'>{children}</div>
    </div>
  );
};

export default TableToolbarWrapper;
