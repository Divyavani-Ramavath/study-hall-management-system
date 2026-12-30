// The "Payments" section of the student details page:
// amount left to pay, fee records, and every payment including cancelled ones.
import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { badgeClass, formatDate, formatRupees } from '../format.js';
import CancelPaymentForm from './CancelPaymentForm.jsx';
import PaymentForm from './PaymentForm.jsx';
import SendReminderButton from './SendReminderButton.jsx';

// onReminderSent lets the details page load the reminder history again
export default function StudentFees({ studentId, onReminderSent }) {
  const [data, setData] = useState(null); // { fees, totalPending, totalOverdue } from the server
  const [error, setError] = useState('');
  const [payingFee, setPayingFee] = useState(null); // the fee in the payment form
  const [cancelling, setCancelling] = useState(null); // { feeId, payment } in the cancel form

  async function loadFees() {
    setError('');
    try {
      setData(await api(`/students/${studentId}/fees`));
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    loadFees();
  }, [studentId]);

  function handleSaved() {
    setPayingFee(null);
    setCancelling(null);
    loadFees();
  }

  // Put the payments of all fees in one list, newest first
  const history = (data?.fees ?? [])
    .flatMap((fee) => fee.payments.map((payment) => ({ fee, payment })))
    .sort((a, b) => b.payment.date.localeCompare(a.payment.date));

  return (
    <section className="card full">
      <h2>Payments</h2>

      {error && (
        <>
          <p className="status error" role="alert">
            {error}
          </p>
          <button onClick={loadFees}>Try again</button>
        </>
      )}

      {!error && !data && <p>Loading fees...</p>}

      {!error && data && (
        <>
          <p>
            Total pending: <strong>{formatRupees(data.totalPending + data.totalOverdue)}</strong>
            {data.totalOverdue > 0 && ` (${formatRupees(data.totalOverdue)} is overdue)`}
          </p>

          <h3>Fee records</h3>
          {data.fees.length === 0 && <p className="empty">No fee records yet.</p>}
          {data.fees.length > 0 && (
            <div className="table-scroll">
              <table className="table wide">
                <thead>
                  <tr>
                    <th>Due date</th>
                    <th>Cabin</th>
                    <th>Amount</th>
                    <th>Paid</th>
                    <th>Remaining</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {data.fees.map((fee) => (
                    <tr key={fee.id}>
                      <td data-label="Due date">{formatDate(fee.dueDate)}</td>
                      <td data-label="Cabin">{fee.cabinNumber}</td>
                      <td data-label="Amount">{formatRupees(fee.amount)}</td>
                      <td data-label="Paid">{formatRupees(fee.paid)}</td>
                      <td data-label="Remaining">{formatRupees(fee.remaining)}</td>
                      <td data-label="Status">
                        <span className={badgeClass(fee.status)}>{fee.status}</span>
                      </td>
                      <td data-label="Actions">
                        {fee.remaining > 0 ? (
                          <div className="actions">
                            <button
                              onClick={() => setPayingFee(fee)}
                              aria-label={`Record payment for ${formatDate(fee.dueDate)}`}
                            >
                              Record payment
                            </button>
                            <SendReminderButton fee={fee} onSent={onReminderSent} />
                          </div>
                        ) : (
                          '-'
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <h3>Payment history</h3>
          {history.length === 0 && <p className="empty">No payments yet.</p>}
          {history.length > 0 && (
            <div className="table-scroll">
              <table className="table wide">
                <thead>
                  <tr>
                    <th>Paid on</th>
                    <th>Amount</th>
                    <th>Method</th>
                    <th>For fee due</th>
                    <th>Note</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {history.map(({ fee, payment }) => (
                    <tr key={payment.id} className={payment.cancelled ? 'cancelled' : ''}>
                      <td data-label="Paid on">{formatDate(payment.date)}</td>
                      <td data-label="Amount" className="amount">
                        {formatRupees(payment.amount)}
                      </td>
                      <td data-label="Method">{payment.method}</td>
                      <td data-label="For fee due">{formatDate(fee.dueDate)}</td>
                      <td data-label="Note" className="long-text">
                        {payment.note || '-'}
                      </td>
                      <td data-label="Status" className="long-text">
                        {payment.cancelled
                          ? `Cancelled on ${formatDate(payment.cancelledOn)}: ${payment.cancelReason}`
                          : 'Received'}
                      </td>
                      <td data-label="Actions">
                        {payment.cancelled ? (
                          '-'
                        ) : (
                          <button
                            className="secondary"
                            onClick={() => setCancelling({ feeId: fee.id, payment })}
                            aria-label={`Cancel payment of ${formatRupees(payment.amount)}`}
                          >
                            Cancel
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {payingFee && (
        <PaymentForm fee={payingFee} onSaved={handleSaved} onClose={() => setPayingFee(null)} />
      )}
      {cancelling && (
        <CancelPaymentForm
          feeId={cancelling.feeId}
          payment={cancelling.payment}
          onSaved={handleSaved}
          onClose={() => setCancelling(null)}
        />
      )}
    </section>
  );
}
