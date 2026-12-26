import React from "react";
import { useOutletContext, useParams } from "react-router-dom";
import { useLoad } from "./api";
import { Loader } from "./ui";
import Editor from "./DocEditor";

// New and edit forms: /kind/new and /kind/:id/edit
const Existing = ({ kind, id }) => {
  const { data } = useLoad(`/docs/${kind}/${id}`);
  return data ? <Editor kind={kind} doc={data} /> : <Loader />;
};

const Docs = ({ kind }) => {
  const { id } = useParams();
  const { settings } = useOutletContext();
  if (!settings.data) return <Loader />;
  return id === "new" ? <Editor kind={kind} /> : <Existing key={id} kind={kind} id={id} />;
};

export default Docs;
