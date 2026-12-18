import React from 'react';
import { Play, Trash2 } from 'lucide-react';
import type { ShipmentQuery } from '../shared/types';

export interface SavedLanePreset {
  id: string;
  label: string;
  savedAt: string;
  query: ShipmentQuery;
}

interface SavedLanesViewProps {
  lanes: SavedLanePreset[];
  onLoadLane: (query: ShipmentQuery) => void;
  onDeleteLane: (id: string) => void;
}

export const SavedLanesView: React.FC<SavedLanesViewProps> = ({
  lanes,
  onLoadLane,
  onDeleteLane,
}) => {
  return (
    <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-200">
        <h2 className="text-base font-semibold text-slate-900">Saved Shipping Lanes</h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Re-run your frequent origin-to-destination container searches in one click.
        </p>
      </div>

      {lanes.length === 0 ? (
        <div className="py-12 px-6 text-center space-y-2">
          <p className="text-sm font-medium text-slate-800">No saved lanes yet</p>
          <p className="text-xs text-slate-500">
            Configure your origin, destination, and container parameters in Rate Comparison and click Save Lane.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="bg-slate-100 border-b border-slate-200 text-slate-700 font-semibold">
                <th className="py-2.5 px-4">Lane</th>
                <th className="py-2.5 px-4">Equipment</th>
                <th className="py-2.5 px-4">Term / Incoterm</th>
                <th className="py-2.5 px-4">Cargo</th>
                <th className="py-2.5 px-4 font-mono">Saved Date</th>
                <th className="py-2.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {lanes.map((lane) => (
                <tr key={lane.id} className="hover:bg-slate-50">
                  <td className="py-3 px-4 font-semibold text-slate-900 font-mono">
                    {lane.query.originCode} → {lane.query.destinationCode}
                    <div className="font-sans font-normal text-[11px] text-slate-500">
                      {lane.query.originName} to {lane.query.destinationName}
                    </div>
                  </td>
                  <td className="py-3 px-4 font-mono tabular-nums text-slate-800">
                    {lane.query.quantity} × {lane.query.containerSize} ({lane.query.grossWeightKg} kg)
                  </td>
                  <td className="py-3 px-4 font-mono text-slate-700">
                    {lane.query.serviceTerm} · {lane.query.incoterm}
                  </td>
                  <td className="py-3 px-4 text-slate-700">{lane.query.cargoNature}</td>
                  <td className="py-3 px-4 font-mono tabular-nums text-slate-500">
                    {new Date(lane.savedAt).toLocaleDateString()}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onLoadLane(lane.query)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-sky-700 rounded hover:bg-sky-800"
                      >
                        <Play className="w-3 h-3" />
                        Run Search
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteLane(lane.id)}
                        title="Delete saved lane"
                        className="p-1.5 text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
