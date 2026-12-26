import React from "react";
import { LuTruck, LuCircleHelp, LuCircleCheck, LuUndo2, LuFileText } from "react-icons/lu";

const Node = ({ icon: Icon, bad, children }) => <span className={`inv-node${bad ? " bad" : ""}`}><Icon size={14} />{children}</span>;
const Edge = ({ children }) => <span className="inv-edge">{children}</span>;

const ChallanIntro = ({ onCreate }) => (
  <>
    <div className="inv-hero">
      <h2>Deliver Goods effectively!</h2>
      <p>Create, customize and print professional Delivery Challans</p>
      <button type="button" className="inv-btn primary" onClick={onCreate}>Create Delivery Challan</button>
    </div>
    <div className="inv-cycle">
      <h2>Life cycle of a Delivery Challan</h2>
      <div className="inv-case">
        <h4>Case 1: Relocating goods</h4>
        <div className="inv-flow">
          <Node icon={LuTruck}>Create delivery challan</Node>
          <Edge>Convert to open</Edge>
          <Node icon={LuCircleHelp}>Goods delivered?</Node>
          <div className="inv-branch">
            <div><Edge>Yes</Edge><Node icon={LuCircleCheck}>Mark as delivered</Node></div>
            <div><Edge>No</Edge><Node icon={LuUndo2} bad>Mark as returned</Node></div>
          </div>
        </div>
      </div>
      <div className="inv-case">
        <h4>Case 2: Delivering goods</h4>
        <div className="inv-flow">
          <Node icon={LuTruck}>Create delivery challan</Node>
          <Edge>Convert to open</Edge>
          <Node icon={LuCircleHelp}>Sale completed?</Node>
          <div className="inv-branch">
            <div><Edge>Yes</Edge><Node icon={LuFileText}>Convert to invoice</Node></div>
            <div><Edge>No</Edge><Node icon={LuUndo2} bad>Mark as returned</Node></div>
          </div>
        </div>
      </div>
    </div>
  </>
);

export default ChallanIntro;
