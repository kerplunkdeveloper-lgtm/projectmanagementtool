import React from "react";
import { useNavigate } from "react-router-dom";
import { LuFileText, LuMail, LuBellRing, LuSmartphone, LuLandmark, LuBanknote, LuCreditCard, LuCircleCheck } from "react-icons/lu";

const Node = ({ icon: Icon, children }) => <span className="inv-node"><Icon size={14} />{children}</span>;

const PaymentIntro = () => {
  const navigate = useNavigate();
  return (
    <>
      <div className="inv-hero">
        <h2>No payments received, yet</h2>
        <p>Payments will be added once your customers pay for their invoices.</p>
        <button type="button" className="inv-btn primary" onClick={() => navigate("/invoiceuser/invoices?view=unpaid")}>Go to unpaid invoices</button>
      </div>
      <div className="inv-cycle">
        <h2>Life cycle of a Customer Payment</h2>
        <div className="inv-case">
          <div className="inv-flow">
            <Node icon={LuFileText}>Invoice</Node><span className="inv-edge">Send</span>
            <Node icon={LuMail}>Email / WhatsApp</Node><span className="inv-edge">Follow up</span>
            <Node icon={LuBellRing}>Reminder</Node>
          </div>
        </div>
        <div className="inv-case">
          <h4>Customer pays by</h4>
          <div className="inv-flow">
            <Node icon={LuSmartphone}>UPI</Node><Node icon={LuLandmark}>Bank</Node><Node icon={LuCreditCard}>Card</Node><Node icon={LuBanknote}>Cash / Cheque</Node>
          </div>
        </div>
        <div className="inv-case">
          <div className="inv-flow"><Node icon={LuCircleCheck}>Record the payment here</Node></div>
        </div>
      </div>
    </>
  );
};

export default PaymentIntro;
