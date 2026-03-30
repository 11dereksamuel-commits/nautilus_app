"use client";

import { ApolloClient, InMemoryCache, HttpLink } from '@apollo/client';
import { ApolloProvider } from '@apollo/client/react';
import { MainContainer } from '@/shared/components/layout/MainContainer';

// Fix for Apollo Client v4+ options error
const httpLink = new HttpLink({
  uri: '/api/graphql',
});

const client = new ApolloClient({
  link: httpLink,
  cache: new InMemoryCache(),
});

export default function Home() {
  return (
    <ApolloProvider client={client}>
      <div className="bg-mesh" />
      <MainContainer />
    </ApolloProvider>
  );
}
