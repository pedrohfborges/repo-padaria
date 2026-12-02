import React from 'react';
import { createPortal } from 'react-dom';
import { Company, Product, RecurringOrderConfig } from '../types';
import RecurringOrderConfigPanel from './RecurringOrderConfig';
import { XMarkIcon } from './Icons';

interface RecurringOrderModalProps {
  company: Company;
  products: Product[];
  onSave: (recurringOrders: RecurringOrderConfig[]) => void;
  onClose: () => void;
}

const RecurringOrderModal: React.FC<RecurringOrderModalProps> = ({
  company,
  products,
  onSave,
  onClose,
}) => {
  return createPortal(
    <div
      className="fixed inset-0 z-[100] bg-slate-900/55 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Recorrência — {company.name}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Defina os pedidos automáticos de manhã e tarde
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto">
          <RecurringOrderConfigPanel
            company={company}
            products={products}
            onSave={(updated) => {
              onSave(updated);
              onClose();
            }}
          />
        </div>
      </div>
    </div>,
    document.body
  );
};

export default RecurringOrderModal;