import { useEffect } from "react";

function RejectModal({ open, onClose, onSubmit, loading }) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div className="relative w-full max-w-2xl rounded-2xl bg-white/5 p-6 shadow-2xl backdrop-blur-lg">
        <h3 className="text-lg font-semibold text-white">Reject Leave</h3>
        <p className="text-sm text-slate-300 mt-1">Please provide a reason for rejecting this leave. This reason will be sent to the employee.</p>

        <textarea id="rejectReason" placeholder="Enter rejection reason" rows={6} className="mt-4 w-full rounded-lg bg-slate-900/70 p-3 text-white outline-none border border-slate-700" />

        <div className="mt-4 flex items-center justify-end gap-3">
          <button onClick={onClose} className="rounded-xl bg-white/5 px-4 py-2 text-slate-200">Cancel</button>
          <button id="rejectSubmit" disabled className="rounded-xl bg-red-600 px-4 py-2 text-white opacity-60">Reject</button>
        </div>
      </div>
      <script>
        {`(function(){
          const textarea = document.getElementById('rejectReason');
          const submit = document.getElementById('rejectSubmit');
          if (!textarea || !submit) return;
          textarea.addEventListener('input', ()=>{
            const val = textarea.value.trim();
            submit.disabled = val.length === 0;
            submit.classList.toggle('opacity-60', val.length===0);
          });
          submit.addEventListener('click', ()=>{
            const val = textarea.value.trim();
            if(val.length>0){
              window.__rejectModalSubmit && window.__rejectModalSubmit(val);
            }
          });
        })()`}
      </script>
    </div>
  );
}

export default RejectModal;
